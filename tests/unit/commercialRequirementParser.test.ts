import assert from "node:assert/strict";
import test from "node:test";
import { csvToWorkbook, saveWorkbook } from "ooxml-core/xlsx/load";
import {
  buildGuardedProductIdentityBrief,
  parseCommercialRequirementRows,
} from "../../src/domain/commercialRequirementParser.ts";
import {
  isRequirementSheet,
  parseRequirementSheetStructured,
  prepareRequirementInput,
} from "../../src/features/creation/requirementSheet.ts";

test("parseCommercialRequirementRows extracts structured shots, narrative order, and mandatory specs", () => {
  const plan = parseCommercialRequirementRows(
    [
      [
        "页面类型",
        "主标题",
        "副标题",
        "卖点",
        "产品参数",
        "市场语言",
        "尺寸",
        "数量",
      ],
      [
        "商品首图",
        "AeroCool Pro 静音冷风扇",
        "22dB 图书馆级静音",
        "无叶安全风道; 12档变频",
        "功率 35W; 噪音 <=22dB",
        "zh-CN",
        "1:1",
        "1",
      ],
      [
        "连续 A+",
        "全屋空气循环系统",
        "广域送风",
        "8米远距送风; 磁吸遥控",
        "送风距离 8m",
        "zh-CN",
        "21:9",
        "2",
      ],
    ],
    "fan-brief.xlsx",
  );

  assert.equal(plan.totalRequestedImages, 3);
  assert.deepEqual(plan.narrativeSequence, ["hero", "continuous_a_plus"]);
  assert.equal(plan.shots[1].width, 2520);
  assert.equal(plan.shots[1].height, 1080);
  assert.ok(plan.mandatoryProductSpecs.includes("功率 35W"));
  assert.ok(plan.mandatoryProductSpecs.includes("噪音 <=22dB"));
});

test("buildGuardedProductIdentityBrief marks unseen angles as unknown in single-image mode", () => {
  const brief = buildGuardedProductIdentityBrief({
    productName: "AeroCool Pro",
    category: "小家电",
    confirmedViews: ["front"],
    mandatorySpecs: ["功率 35W", "无侧面实体按键"],
    referenceAssetIds: ["asset-aaaaaaaaaaaaaaaaaaaaaaaa"],
  });
  assert.equal(brief.singleImageMode, true);
  assert.ok(brief.unknownViewpoints.includes("back"));
  assert.ok(brief.unknownViewpoints.includes("bottom"));
  assert.ok(
    brief.hardAcceptanceConstraints.some((c) => /未知视角禁编造锁/.test(c)),
  );
});

test("requirementSheet parses real .xlsx workbooks via ooxml-core alongside CSV", async () => {
  const csv = [
    "页面类型,主标题,卖点,产品参数,尺寸",
    "商品首图,AeroCool Pro,无叶静音,功率 35W,1:1",
    "产品细节图,精密风道,低风阻格栅,网孔 3mm,3:4",
  ].join("\n");
  const wb = csvToWorkbook(csv, { sheetName: "VisualBrief" });
  const xlsxBytes = await saveWorkbook(wb, "xlsx");
  const xlsxBlob = new Blob([xlsxBytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const attachment = {
    id: "att-xlsx-1",
    assetId: "doc-xlsx-1",
    name: "product-brief.xlsx",
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    size: xlsxBytes.byteLength,
  };
  assert.equal(isRequirementSheet(attachment), true);

  const structured = await parseRequirementSheetStructured(
    attachment,
    async () => xlsxBlob,
  );
  assert.deepEqual(structured.narrativeSequence, ["hero", "detail_closeup"]);
  assert.deepEqual(structured.mandatoryProductSpecs, ["功率 35W", "网孔 3mm"]);

  const prepared = await prepareRequirementInput(
    {
      prompt: "按商业表规划套图",
      model: "gpt-image-1",
      kind: "image",
      attachments: [attachment],
    },
    async () => xlsxBlob,
  );
  assert.equal(prepared.attachments.length, 0);
  assert.equal(prepared.requirementSheets?.length, 1);
  assert.match(prepared.prompt, /AeroCool Pro/);
});
