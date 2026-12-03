const express = require("express");
const { jsonError, requireAuth, sessionUser } = require("../auth/access");
const { requireCsrf } = require("../auth/session");
const { validateId } = require("../auth/validation");
const { conditions, freshnessMinutes, estimateStatus, recommend } = require("./status");

const parseJson = express.json({ limit: "16kb" });

async function transaction(pool, action) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await action(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function readReports(pool, filter, params) {
  const [rows] = await pool.execute(
    `SELECT r.id, r.resource_id AS resourceId, r.user_id AS userId,
            r.\`condition\`, r.comment, r.created_at AS createdAt,
            TIMESTAMPDIFF(MICROSECOND, r.created_at, CURRENT_TIMESTAMP(3)) / 60000000 AS ageMinutes,
            COALESCE(v.confirms, 0) AS confirms, COALESCE(v.disputes, 0) AS disputes
       FROM reports r
       LEFT JOIN (
         SELECT report_id, SUM(vote = 'confirm') AS confirms, SUM(vote = 'dispute') AS disputes
         FROM votes GROUP BY report_id
       ) v ON v.report_id = r.id
       WHERE r.hidden = FALSE AND ${filter}
       ORDER BY r.created_at DESC, r.id DESC`, params);
  return rows.map(row => ({
    ...row,
    ageMinutes: Number(row.ageMinutes),
    confirms: Number(row.confirms),
    disputes: Number(row.disputes)
  }));
}

function isActiveReport(category, report) {
  return report.ageMinutes < freshnessMinutes && conditions[category].includes(report.condition);
}

async function readActiveResources(pool) {
  const [resources] = await pool.execute(
    "SELECT id, name, category, building, description, features FROM resources WHERE active = TRUE ORDER BY id");
  const reports = await readReports(pool,
    `r.created_at >= CURRENT_TIMESTAMP(3) - INTERVAL ${freshnessMinutes} MINUTE
     AND EXISTS (SELECT 1 FROM resources s WHERE s.id = r.resource_id AND s.active = TRUE)`, []);
  const reportsByResource = new Map(resources.map(resource => [resource.id, []]));

  for (const report of reports) {
    reportsByResource.get(report.resourceId)?.push(report);
  }

  return resources.map(resource => {
    const active = reportsByResource.get(resource.id).filter(report => isActiveReport(resource.category, report));
    const { status } = estimateStatus(resource.category, active);
    return { ...resource, status, reportCount: active.length };
  });
}

function mountReportRoutes(app, pool) {
  function requireDatabase(req, res, next) {
    if (pool) return next();
    return jsonError(res, 503, "DATABASE_UNAVAILABLE", "MySQL is required for this feature.");
  }

  app.get("/api/resources", requireDatabase, async (req, res) => {
    res.set("Cache-Control", "no-store");
    const resources = await readActiveResources(pool);
    res.json({ resources });
  });

  app.get("/api/dashboard", requireDatabase, async (req, res) => {
    res.set("Cache-Control", "no-store");
    const resources = await readActiveResources(pool);
    const summary = {
      activeResources: resources.length,
      activeReports: 0,
      observedResources: 0,
      favorable: 0,
      unfavorable: 0
    };

    for (const resource of resources) {
      const options = conditions[resource.category];
      summary.activeReports += resource.reportCount;
      if (resource.reportCount > 0) summary.observedResources++;
      if (resource.status === options[0]) summary.favorable++;
      if (resource.status === options[options.length - 1]) summary.unfavorable++;
    }

    res.json(summary);
  });

  app.get("/api/resources/:id/reports", requireDatabase, async (req, res) => {
    const id = validateId(req.params.id);
    if (!id) return jsonError(res, 400, "INVALID_ID", "Enter a valid resource ID.");
    const [[resource]] = await pool.execute(
      "SELECT category FROM resources WHERE id = ? AND active = TRUE", [id]);
    if (!resource) return jsonError(res, 404, "RESOURCE_NOT_FOUND", "Resource not found.");

    const reports = await readReports(pool, "r.resource_id = ?", [id]);
    const { status } = estimateStatus(resource.category, reports);
    const user = sessionUser(req);
    const votes = new Map();
    if (user) {
      const [rows] = await pool.execute(
        "SELECT v.report_id AS id, v.vote FROM votes v JOIN reports r ON r.id = v.report_id WHERE r.resource_id = ? AND v.user_id = ?",
        [id, user.id]);
      for (const row of rows) votes.set(row.id, row.vote);
    }

    const history = reports.map(report => ({
      ...report,
      active: isActiveReport(resource.category, report),
      expired: report.ageMinutes >= freshnessMinutes,
      myVote: votes.get(report.id) ?? null
    }));
    res.set("Cache-Control", "no-store");
    res.json({ status, conditions: conditions[resource.category], reports: history });
  });

  app.post("/api/resources/:id/reports", requireAuth, requireCsrf, requireDatabase, parseJson, async (req, res) => {
    const id = validateId(req.params.id);
    if (!id) return jsonError(res, 400, "INVALID_ID", "Enter a valid resource ID.");
    const { condition, comment } = req.body ?? {};
    if (comment !== undefined && (typeof comment !== "string" || comment.length > 500)) {
      return jsonError(res, 400, "INVALID_COMMENT", "Enter a comment of up to 500 characters.");
    }
    const result = await transaction(pool, async db => {
      // Lock the resource so simultaneous reports cannot both pass the cooldown check.
      const [[resource]] = await db.execute(
        "SELECT category FROM resources WHERE id = ? AND active = TRUE FOR UPDATE", [id]);
      if (!resource) return [404, "RESOURCE_NOT_FOUND", "Resource not found."];
      if (!conditions[resource.category].includes(condition)) {
        return [400, "INVALID_CONDITION", "Choose a condition for this resource category."];
      }
      const [[recent]] = await db.execute(
        `SELECT id FROM reports WHERE resource_id = ? AND user_id = ?
         AND created_at > CURRENT_TIMESTAMP(3) - INTERVAL 10 MINUTE LIMIT 1`,
        [id, req.user.id]);
      if (recent) return [409, "DUPLICATE_REPORT", "Wait 10 minutes before reporting this resource again."];
      const [insert] = await db.execute(
        "INSERT INTO reports (resource_id, user_id, \`condition\`, comment) VALUES (?, ?, ?, ?)",
        [id, req.user.id, condition, comment?.trim() || null]);
      return insert.insertId;
    });
    if (Array.isArray(result)) return jsonError(res, ...result);
    res.status(201).json({ id: result });
  });

  app.put("/api/reports/:id/vote", requireAuth, requireCsrf, requireDatabase, parseJson, async (req, res) => {
    const id = validateId(req.params.id);
    if (!id) return jsonError(res, 400, "INVALID_ID", "Enter a valid report ID.");
    const vote = req.body?.vote;
    if (vote !== "confirm" && vote !== "dispute") {
      return jsonError(res, 400, "INVALID_VOTE", "Choose confirm or dispute.");
    }
    const result = await transaction(pool, async db => {
      const [[report]] = await db.execute(
        `SELECT r.user_id AS userId FROM reports r JOIN resources s ON s.id = r.resource_id
         WHERE r.id = ? AND r.hidden = FALSE AND s.active = TRUE FOR UPDATE`, [id]);
      if (!report) return [404, "REPORT_NOT_FOUND", "Report not found."];
      if (report.userId === req.user.id) return [403, "SELF_VOTE", "You cannot vote on your own report."];
      await db.execute(
        "INSERT INTO votes (report_id, user_id, vote) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE vote = ?",
        [id, req.user.id, vote, vote]);
      const [[totals]] = await db.execute(
        "SELECT SUM(vote = 'confirm') AS confirms, SUM(vote = 'dispute') AS disputes FROM votes WHERE report_id = ?",
        [id]);
      return { vote, confirms: Number(totals.confirms), disputes: Number(totals.disputes) };
    });
    if (Array.isArray(result)) return jsonError(res, ...result);
    res.json(result);
  });

  app.get("/api/recommendations", requireDatabase, async (req, res) => {
    const { category, building = "", preference } = req.query;
    if (typeof category !== "string" || !Object.hasOwn(conditions, category) ||
        !conditions[category].includes(preference) || typeof building !== "string" || building.length > 120) {
      return jsonError(res, 400, "INVALID_PREFERENCES", "Choose a category, location, and matching condition.");
    }
    const [resources] = await pool.execute(
      `SELECT id, name, category, building FROM resources
       WHERE active = TRUE AND category = ? AND (? = '' OR building = ?)`,
      [category, building, building]);
    const reports = await readReports(pool,
      `r.created_at > CURRENT_TIMESTAMP(3) - INTERVAL ${freshnessMinutes} MINUTE AND
       r.resource_id IN (SELECT id FROM resources WHERE active = TRUE AND category = ?
                         AND (? = '' OR building = ?))`, [category, building, building]);
    const reportsByResource = new Map(resources.map(resource => [resource.id, []]));
    for (const report of reports) reportsByResource.get(report.resourceId)?.push(report);
    res.json({ recommendations: recommend(resources, reportsByResource, preference) });
  });

  app.get("/api/recommendation-options", requireDatabase, async (req, res) => {
    const [rows] = await pool.execute("SELECT DISTINCT building FROM resources WHERE active = TRUE ORDER BY building");
    res.json({ conditions, buildings: rows.map(row => row.building) });
  });
}

module.exports = { mountReportRoutes };
