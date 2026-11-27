---
id: example-article-id
kind: article
title: A short, plain title
source: Vera team
---
Files starting with an underscore are skipped, so this template is never uploaded.

Copy it to a new file in this folder, for example knowledge/articles/regular-bedtime.md, and write the
text in plain paragraphs. Lumi answers only from what search returns, so keep every sentence true
and inside what the sources say. Long articles are split into passages automatically.

For a study, use kind: study and add these lines to the front matter. A study without them is
refused, because Lumi never cites a paper that was not checked on doi.org and Crossref
(docs/RESEARCH.md):

  url: https://doi.org/10.xxxx/xxxxx
  citation: Author and others, Journal 2025
  year: 2025
  finding: One plain sentence of what the study found.
  strength: strong | moderate | emerging | correlational
  caveat: The one limit Lumi should mention.
  verified: true

Then run: npm run kb:upload
