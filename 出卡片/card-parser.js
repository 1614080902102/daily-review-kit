(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.CardParser = api;
})(this, function () {
  function escapeHtml(str = "") {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function inlineFormat(str = "") {
    return escapeHtml(str).replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  function sectionBetween(text, start, endList) {
    const startIdx = text.indexOf(start);
    if (startIdx === -1) return "";
    const from = startIdx + start.length;
    let endIdx = text.length;
    for (const end of endList) {
      const idx = text.indexOf(end, from);
      if (idx !== -1 && idx < endIdx) endIdx = idx;
    }
    return text.slice(from, endIdx).trim();
  }

  function parseBulletSection(text, title) {
    const match = text.match(
      new RegExp(`### ${title}\\n([\\s\\S]*?)(?=\\n### |\\n---|$)`)
    );
    if (!match) return "";
    return match[1]
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.startsWith("- "))
      .map((l) => `<li>${inlineFormat(l.slice(2))}</li>`)
      .join("\n");
  }

  function parseBodySections(text) {
    const sec = sectionBetween(text, "## 身体状态", ["\n---", "\n## "]);
    if (!sec) return [];

    // 优先按表格解析；表格单元里常含冒号（如 23:51），不能走 label：value 回退
    const tableLines = sec.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("|"));
    if (tableLines.length) {
      return tableLines
        .filter((l) => !l.includes("---"))
        .slice(1)
        .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()))
        .filter((cols) => cols.length >= 2 && cols.some(Boolean))
        .map((cols) => ({ label: cols[0], html: inlineFormat(cols[1]) }));
    }

    // 回退：`项目：值` 行格式
    return sec
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => l.replace(/^- /, ""))
      .map((l) => l.match(/^([^：:]+)[：:]\s*(.+)$/))
      .filter(Boolean)
      .map((m) => ({ label: m[1].trim(), html: inlineFormat(m[2].trim()) }));
  }

  function parseBodyRows(text) {
    return parseBodySections(text)
      .map((s) => `<tr><td>${inlineFormat(s.label)}</td><td>${s.html}</td></tr>`)
      .join("\n");
  }

  function parseLearningRows(text) {
    const sec = sectionBetween(text, "## 学习记录", ["\n**卡点**", "\n## "]);
    const lines = sec
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.startsWith("|") && !l.includes("---"));
    return lines
      .slice(1)
      .map((l) => {
        const cols = l.split("|").slice(1, -1).map((c) => c.trim());
        if (cols.length < 2) return "";
        return `<tr><td>${inlineFormat(cols[0])}</td><td>${inlineFormat(cols[1])}</td></tr>`;
      })
      .filter(Boolean)
      .join("\n");
  }

  function parseSimpleList(text, marker, endList) {
    const sec = sectionBetween(text, marker, endList);
    return sec
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.startsWith("- "))
      .map((l) => `<li>${inlineFormat(l.slice(2))}</li>`)
      .join("\n");
  }

  function renderMood(text) {
    return sectionBetween(text, "## 心情与感受", ["\n---", "\n## "])
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => l.replace(/^> ?/, "").replace(/^- /, ""))
      .filter(Boolean)
      .map((l) => inlineFormat(l))
      .join("<br><br>");
  }

  function parseTomorrow(text) {
    return sectionBetween(text, "## 明日三件事", [])
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => /^\d+\.\s/.test(l))
      .map((l) => `<li>${inlineFormat(l.replace(/^\d+\.\s*/, ""))}</li>`)
      .join("\n");
  }

  function buildCard(md, opts = {}) {
    const sign = (opts.sign || "").trim();
    const quote = (md.match(/> 每日一句：(.+)/) || [, ""])[1].trim();
    const dateLine = (md.match(/^#\s+(\d{4}-\d{2}-\d{2})\s+日记录/m) || [, ""])[1];
    let weekday = "";
    if (dateLine) {
      weekday = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"][
        new Date(dateLine + "T12:00:00").getDay()
      ];
    }

    const bodyRows = parseBodyRows(md);
    const study = parseBulletSection(md, "学习");
    const work = parseBulletSection(md, "工作 / 项目");
    const life = parseBulletSection(md, "生活事务");
    const learningRows = parseLearningRows(md);
    const blockers = parseSimpleList(md, "**卡点**：", ["\n**明日继续**", "\n## "]);
    const tomorrowContinue = parseSimpleList(md, "**明日继续**：", ["\n---", "\n## "]);
    const mood = renderMood(md);
    const tomorrow = parseTomorrow(md);

    const sub = (title, items) =>
      items ? `<h3>${title}</h3><ul>${items}</ul>` : "";

    const hasLearning = Boolean(learningRows || blockers || tomorrowContinue);
    const learningBlock = (label, items) =>
      items ? `<div class="block-label">${label}</div><ul>${items}</ul>` : "";

    let num = 0;
    const tag = () => `§${String(++num).padStart(2, "0")}`;

    const sections = [];
    sections.push(
      `<section><h2 data-num="${tag()}">身体状态</h2><table>${bodyRows}</table></section>`
    );
    const completed = sub("学习", study) + sub("工作 / 项目", work) + sub("生活事务", life);
    if (completed) {
      sections.push(`<section><h2 data-num="${tag()}">今日完成</h2>${completed}</section>`);
    }
    if (hasLearning) {
      sections.push(
        `<section><h2 data-num="${tag()}">学习记录</h2>` +
          (learningRows ? `<table>${learningRows}</table>` : "") +
          learningBlock("卡点", blockers) +
          learningBlock("明日继续", tomorrowContinue) +
          `</section>`
      );
    }
    if (mood) {
      sections.push(
        `<section><h2 data-num="${tag()}">心情与感受</h2><div class="mood">${mood}</div></section>`
      );
    }
    if (tomorrow) {
      sections.push(
        `<section class="tomorrow"><h2 data-num="${tag()}">明日三件事</h2><ol>${tomorrow}</ol></section>`
      );
    }

    const footer = sign ? `<div class="footer">@ ${escapeHtml(sign)}</div>` : "";
    const watermark = sign
      ? `<div class="watermark"><span>${escapeHtml(sign)} · ${escapeHtml(sign)} · ${escapeHtml(sign)} · ${escapeHtml(sign)}</span></div>`
      : "";

    const card =
      `<div class="card">` +
      `<div class="date">${escapeHtml(dateLine)}${weekday ? " · " + weekday : ""}</div>` +
      `<div class="title">日记录</div>` +
      (quote ? `<div class="quote">${inlineFormat(quote)}</div>` : "") +
      sections.join("") +
      footer +
      `</div>` +
      watermark;

    return card;
  }

  return {
    escapeHtml,
    inlineFormat,
    sectionBetween,
    parseBulletSection,
    parseBodySections,
    parseBodyRows,
    parseLearningRows,
    parseSimpleList,
    renderMood,
    parseTomorrow,
    buildCard,
  };
});
