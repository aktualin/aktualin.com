import { defaultSchema, type Schema } from "hast-util-sanitize";

// The real defence against author-supplied HTML is that remark-rehype runs
// without allowDangerousHtml, so raw HTML never becomes DOM. This schema is
// defence in depth: it allows exactly the data-* attributes our directive
// transformer emits, and nothing else.
export const articleSchema: Schema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    div: [
      ...(defaultSchema.attributes?.div ?? []),
      "dataEmbed",
      "dataId",
      "dataTitle",
      "dataUrl",
      "dataAlt",
      "dataCaption",
      "dataCredit",
      "dataWidth",
      "dataHeight",
      "dataPoster",
      "dataDuration",
      "dataLang",
      "dataCode",
      "dataFilename",
      "dataMime",
      "dataSize",
      "dataIndicator",
      "dataRange",
    ],
  },
};