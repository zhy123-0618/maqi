// 第一版按接龙末尾的尺码逐行加一，尝试用合计件数检查是否收齐。
function countLines(text) {
  const counts = {};
  for (const line of text.trim().split(/\r?\n/)) {
    const code = line.trim().split(/\s+/).at(-1).toUpperCase().replace(/^XXL$/, "2XL");
    if (/^(XS|S|M|L|XL|[2-5]XL)$/.test(code)) counts[code] = (counts[code] || 0) + 1;
  }
  return counts;
}
module.exports = countLines;
