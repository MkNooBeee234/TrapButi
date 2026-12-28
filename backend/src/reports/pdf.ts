import PDFDocument = require("pdfkit");
export type Entry = {
  design: string;
  shop: string;
  phone: string;
  time: string;
  downloads: number | null;
  repeat: boolean;
};
export type Report = {
  week: string;
  end: string;
  designs: number;
  repeats: number;
  downloads: number;
  rows: Entry[];
};
export function pdf(r: Report): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const d = new PDFDocument({
      size: "A4",
      margin: 0,
      info: { Title: "TrapButi weekly report " + r.week },
    });
    const data: Buffer[] = [];
    d.on("data", (b) => data.push(b))
      .on("end", () => resolve(Buffer.concat(data)))
      .on("error", reject);
    d.registerFont(
      "regular",
      require.resolve("@expo-google-fonts/noto-sans-devanagari/400Regular/NotoSansDevanagari_400Regular.ttf"),
    );
    d.registerFont(
      "bold",
      require.resolve("@expo-google-fonts/noto-sans-devanagari/700Bold/NotoSansDevanagari_700Bold.ttf"),
    );
    const wine = "#5C1D24",
      ink = "#1F2428";
    let page = 0,
      y = 0;
    function header() {
      if (page++) d.addPage();
      d.rect(0, 0, 596, 94).fill(wine);
      d.fillColor("white")
        .font("bold")
        .fontSize(21)
        .text("TrapButi   /   Weekly sharing", 34, 26);
      d.font("regular")
        .fontSize(11)
        .text(
          r.week + "   to   " + r.end + "     •     India Standard Time",
          34,
          61,
        );
      ["Designs", "Shares", "Repeat shares", "Link downloads"].forEach(
        (v, i) => {
          d.fillColor(wine)
            .font("bold")
            .fontSize(18)
            .text(
              String([r.designs, r.rows.length, r.repeats, r.downloads][i]),
              35 + i * 133,
              113,
            );
          d.fillColor(ink)
            .font("regular")
            .fontSize(10)
            .text(v, 35 + i * 133, 136);
        },
      );
      d.rect(30, 163, 535, 28).fill("#F7F5F3");
      [
        "Design",
        "Shop / Trader number",
        "Shared (IST)",
        "Downloads",
        "Repeat",
      ].forEach((s, i) =>
        d
          .fillColor(wine)
          .font("bold")
          .fontSize(9)
          .text(s, [35, 105, 306, 415, 516][i], 173),
      );
      d.fillColor("#5C646D")
        .font("regular")
        .fontSize(9)
        .text(
          "Counts show shares created and link download starts by Sunday night. PNG delivery is untracked.",
          35,
          791,
        )
        .text(
          "Repeat = same design and trader shared previously, including earlier weeks.",
          35,
          807,
        )
        .text("Page " + page, 518, 807);
      y = 200;
    }
    header();
    if (!r.rows.length) d.text("No shares this week.", 35, y);
    for (const row of r.rows) {
      const shop = row.shop.replace(/\s+/g, " ");
      d.font("regular").fontSize(10);
      const nameHeight = Math.ceil(d.heightOfString(shop, { width: 188 }));
      const h = 32 + nameHeight;
      if (y + h > 780) header();
      d.fillColor(ink)
        .font("regular")
        .fontSize(10)
        .text(shop, 105, y, { width: 188 });
      d.font("regular")
        .fontSize(9)
        .text(row.phone, 105, y + nameHeight + 3)
        .text(row.design, 35, y + 3)
        .text(row.time, 306, y + 3)
        .text(
          row.downloads === null ? "PNG / n.a." : String(row.downloads),
          415,
          y + 3,
        )
        .text(row.repeat ? "Yes" : "No", 516, y + 3);
      y += h;
      d.moveTo(30, y - 9)
        .lineTo(565, y - 9)
        .stroke("#E2DFDA");
    }
    d.end();
  });
}
