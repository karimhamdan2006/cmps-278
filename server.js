const express = require("express");
const app = express();

app.use(express.static(__dirname + "/public"));

app.listen(3000, "127.0.0.1", function () {
  console.log("Campus Pulse is running at http://127.0.0.1:3000");
});