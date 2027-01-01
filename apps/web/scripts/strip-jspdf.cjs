// F6 S75.2 S34.6: jsPDF can also open a PDF in a new window of the browser. For that it has a viewer of pdf.js, and a
// script from another website. We only ever make the bytes of a file, so this code does not go into the site.

const first = 'case"pdfobjectnewwindow":';
const after = 'case"dataurlnewwindow":';

module.exports = function (source) {
  const start = source.indexOf(first);
  const end = source.indexOf(after);
  // Another version of jsPDF can be written differently. Then the build stops, and this is looked at again.
  if (start < 0 || end < start)
    throw new Error("jsPDF has changed: see scripts/strip-jspdf.cjs.");
  return source.slice(0, start) + source.slice(end);
};
