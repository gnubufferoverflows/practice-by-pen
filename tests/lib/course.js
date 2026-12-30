// Reads a course folder (course.md, exams, figures) for the test bench, in the form that server() takes.
"use strict";
const fs = require("fs"), path = require("path"), Exam = require("../../app/exam.js");
function course(dir, only) {
  const about = Exam.parse(fs.readFileSync(path.join(dir, "course.md"), "utf8")), files = {};
  const at = path.join(dir, "figures");
  if (fs.existsSync(at)) for (const f of fs.readdirSync(at)) { const d = fs.readFileSync(path.join(at, f)); files["figures/" + f] = f.endsWith(".svg") ? d.toString("utf8") : d; }
  const exams = fs.readdirSync(path.join(dir, "exams")).filter(f => f.endsWith(".md") && (!only || only.includes(f))).sort().map(f => { const text = fs.readFileSync(path.join(dir, "exams", f), "utf8"); return { id: f.slice(0, -3), title: Exam.parse(text).title, text }; });
  return { meta: about.meta, notes: about.intro, exams, files };
}
module.exports = { course, SAMPLER: path.join(__dirname, "../../examples/sampler") };
