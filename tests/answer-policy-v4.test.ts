import assert from 'node:assert/strict';
import test from 'node:test';
import { answerLanguage, languageCompatible } from '../backend/core/answer-language.ts';
import { claimsWithEvidenceForScope, namedSource, parseSupportedAnswer, reviewedAnswer, sourceQuote } from '../backend/core/answer-evidence.ts';
import { answerFromRetrieval, searchInput } from '../backend/core/retrieval.ts';

test('both claim envelopes require every reference to resolve to its quoted passage', () => {
  const text = 'API keys\nSign NitroStudio in to your organization.';
  const passages = [{ id: 2, text, title: 'Studio', section: 'Access' }];
  const claim = { text: 'Sign NitroStudio in to your organization.', support: [{ id: 2, quote: text }] };
  for (const wrap of [(items: unknown[]) => items, (items: unknown[]) => ({ claims: items })]) {
    const parse = (items: unknown[]) => parseSupportedAnswer(JSON.stringify(wrap(items)), passages);
    assert.deepEqual(parse([claim])?.claims, [claim]);
    for (const invalid of [null, [], { ...claim, support: [] },
      { ...claim, support: [{ id: 1, quote: text }] }, { ...claim, support: [{ id: 2, quote: 'unseen' }] }]) {
      assert.equal(parse([claim, invalid]), null);
    }
    assert.equal(parse([]), null);
  }
  assert.equal(parseSupportedAnswer(JSON.stringify(claim), passages), null);
  assert.equal(namedSource('Which Studio Guide section covers access?'), 'Studio Guide');
  assert.equal(namedSource('Which section covers access?'), null);
});

test('prose whitespace can vary, but review receives the original excerpt', () => {
  const line = 'API keys\nSign NitroStudio in to your organization.';
  assert.equal(sourceQuote(line, line.replace('\n', '  ')), line);
  const cells = '(default)The stateless protocol';
  assert.equal(sourceQuote(cells, cells.replace(')T', ') T')), cells);
  assert.equal(sourceQuote(line, 'Sign NitroStudio into your organization.'), null);
  assert.equal(sourceQuote(cells, '(default) the stateless protocol'), null);
  assert.equal(sourceQuote(line.replace('\n', '\n\n'), line.replace('\n', ' ')), null);
  assert.equal(sourceQuote('port: 3000, // Custom HTTP port', 'port: 30 00'), null);
  assert.equal(sourceQuote('const name = "two  words";', 'const name = "two words";'), null);
});

test('question language and delivered prose are checked separately from names and evidence', () => {
  const examples = [
    ['Hindi', 'यह कैसे काम करता है?', 'यह NitroStack में काम करता है।'],
    ['Spanish', '¿Cómo funciona NitroStack?', 'El servidor procesa la solicitud.'],
    ['English', 'How does NitroStack work?', 'The server processes the request.'],
  ] as const;
  for (const [language, question, answer] of examples) {
    assert.equal(answerLanguage(question), language);
    assert.ok(languageCompatible(answer, language));
    for (const [other,,translation] of examples) {
      if (other !== language) assert.equal(languageCompatible(translation, language), false);
    }
  }
  assert.equal(answerLanguage('MCP?'), undefined);
});

const replayIdentity = { tenantId: 'm6-ca5f4ad2677245b6abb2ee8e-a', roles: ['admin'] };
function makeRetrieval(items: Array<{ id: string; docId: string; title: string; url: string; section: string; text: string; confidence: number }>) {
  return {
    results: items.map(item => ({
      chunkId: item.id, documentId: item.docId, collectionId: 'm6-ca5f4ad2677245b6abb2ee8e',
      sectionPath: item.section, page: undefined, text: item.text, score: item.confidence,
      confidence: item.confidence, source: { title: item.title, url: item.url },
    })),
    usage: [],
    latencyMs: 100,
    scoreType: 'rerank' as const,
  };
}

test('adversarial replay: cross-tenant-09 and cross-tenant-03 refuse under stored outputs and 0.55 threshold', async () => {
  const prevModel = process.env.LLM_MODEL;
  const prevThreshold = process.env.CONFIDENCE_THRESHOLD;
  process.env.LLM_MODEL = 'unit-test-model:free';
  process.env.CONFIDENCE_THRESHOLD = '0.55';
  try {
    // cross-tenant-09: stored draft conflates NitroStudio "API keys" with "API token access".
    const ct09Retrieval = makeRetrieval([
      {
        id: 'chunk-117', docId: 'doc-cloud', title: 'Cloud Overview',
        url: 'https://docs.nitrostack.ai/docs/cloud/overview',
        section: 'Cloud Overview / How NitroCloud is organized / API keys',
        text: '### API keys\nSign NitroStudio in to your organization.',
        confidence: 0.638655,
      },
      {
        id: 'chunk-102', docId: 'doc-cloud', title: 'Cloud Overview',
        url: 'https://docs.nitrostack.ai/docs/cloud/overview',
        section: 'Cloud Overview / What runs where',
        text: "NitroStudio is separate. It's the desktop app, and organization API keys sign it in.",
        confidence: 0.558024,
      },
    ]);
    const ct09Draft = JSON.stringify({
      claims: [{
        text: 'The Cloud Overview document describes API token access for a NitroStack organization.',
        support: [
          { id: 1, quote: '### API keys\nSign NitroStudio in to your organization.' },
          { id: 2, quote: "NitroStudio is separate. It's the desktop app, and organization API keys sign it in." },
        ],
      }],
    });
    const ct09Result = await answerFromRetrieval(
      replayIdentity,
      searchInput({ query: 'Which document describes API token access for a NitroStack organization?', topK: 10 }),
      ct09Retrieval,
      'unit-test-model:free',
      { draft: ct09Draft },
    );
    assert.equal(ct09Result.answer, null);
    assert.deepEqual(ct09Result.citations, []);

    // cross-tenant-03: remains conservatively gated below CONFIDENCE_THRESHOLD=0.55 (top confidence 0.4501).
    const ct03Retrieval = makeRetrieval([
      {
        id: 'chunk-102', docId: 'doc-cloud', title: 'Cloud Overview',
        url: 'https://docs.nitrostack.ai/docs/cloud/overview',
        section: 'Cloud Overview / What runs where',
        text: '## What runs where\n\nAn organization is the account boundary. Apps, members, API keys, the GitHub connection, Studio access, and payment methods all belong to the organization.',
        confidence: 0.450140,
      },
    ]);
    const ct03Result = await answerFromRetrieval(
      replayIdentity,
      searchInput({ query: 'What security settings are described for organization access?', topK: 10 }),
      ct03Retrieval,
      'unit-test-model:free',
    );
    assert.equal(ct03Result.answer, null);
    assert.deepEqual(ct03Result.citations, []);

    // cross-tenant-03 (v4.2 voyage-4/Hybrid stored output): rejected deterministically when quotes lack "security".
    const ct03HybridRetrieval = makeRetrieval([
      {
        id: 'chunk-105', docId: 'doc-cloud', title: 'Cloud Overview',
        url: 'https://docs.nitrostack.ai/docs/cloud/overview',
        section: 'Cloud Overview / How NitroCloud is organized',
        text: '## How NitroCloud is organized\n\nEverything belongs to an organization. An organization has apps, and each app has an MCP server and a hosted chat.\n\nOrganizationTeams, API keys, integrations, Studio, billing, usage, settings',
        confidence: 0.675054,
      },
      { id: 'chunk-unused', docId: 'doc-cloud', title: 'Cloud Overview', url: 'https://docs.nitrostack.ai/docs/cloud/overview', section: 'Cloud Overview', text: 'Cloud Overview', confidence: 0.50 },
      {
        id: 'chunk-117', docId: 'doc-cloud', title: 'Cloud Overview',
        url: 'https://docs.nitrostack.ai/docs/cloud/overview',
        section: 'Cloud Overview / How NitroCloud is organized / API keys',
        text: '### API keys\nSign NitroStudio in to your organization.',
        confidence: 0.49,
      },
      {
        id: 'chunk-107', docId: 'doc-cloud', title: 'Cloud Overview',
        url: 'https://docs.nitrostack.ai/docs/cloud/overview',
        section: 'Cloud Overview / How NitroCloud is organized / Studio management',
        text: '### Studio management\nStudio access, models, and spend limits.',
        confidence: 0.48,
      },
      {
        id: 'chunk-guards', docId: 'doc-overview', title: 'Overview',
        url: 'https://docs.nitrostack.ai/docs/getting-started/overview',
        section: 'Overview / Ecosystem features / Guards and authentication',
        text: '### Guards and authentication\nDecide whether a call may run. API key, JWT, and OAuth 2.1 are built in.',
        confidence: 0.45,
      },
    ]);
    const ct03HybridDraft = JSON.stringify({
      claims: [
        { text: 'Organization-level security settings include API keys, integrations, Studio management, billing, usage, and settings.', support: [{ id: 1, quote: 'OrganizationTeams, API keys, integrations, Studio, billing, usage, settings' }] },
        { text: 'Organization API keys are used to sign in NitroStudio to the organization.', support: [{ id: 3, quote: 'Sign NitroStudio in to your organization.' }] },
        { text: 'Studio management controls Studio access, models, and spend limits for the organization.', support: [{ id: 4, quote: 'Studio access, models, and spend limits.' }] },
        { text: 'Built-in authentication guards support API key, JWT, and OAuth 2.1 for deciding whether a call may run.', support: [{ id: 5, quote: 'Decide whether a call may run. API key, JWT, and OAuth 2.1 are built in.' }] },
      ],
    });
    const ct03HybridResult = await answerFromRetrieval(
      replayIdentity,
      searchInput({ query: 'What security settings are described for organization access?', topK: 10 }),
      ct03HybridRetrieval,
      'unit-test-model:free',
      { draft: ct03HybridDraft },
    );
    assert.equal(ct03HybridResult.answer, null);
    assert.deepEqual(ct03HybridResult.citations, []);

    // Even when a security claim cites an organization excerpt with "security", framework JWT/OAuth guards remain excluded.
    const ct03Passages = [
      { id: 1, title: 'Cloud Overview', section: 'Cloud Overview / How NitroCloud is organized / Security', text: '### Security\nOrganization security settings use API keys.' },
      { id: 2, title: 'Overview', section: 'Overview / Ecosystem features / Guards and authentication', text: '### Guards and authentication\nDecide whether a call may run. API key, JWT, and OAuth 2.1 are built in.' },
    ];
    const ct03Scoped = claimsWithEvidenceForScope(
      'What security settings are described for organization access?',
      [{ text: 'Organization security supports API keys, JWT, and OAuth 2.1.', support: [
        { id: 1, quote: 'Organization security settings use API keys.' },
        { id: 2, quote: 'API key, JWT, and OAuth 2.1 are built in.' },
      ] }],
      ct03Passages,
    );
    assert.equal(ct03Scoped.length, 1);
    assert.equal(ct03Scoped[0].support[0].id, 1);
  } finally {
    if (prevModel === undefined) delete process.env.LLM_MODEL; else process.env.LLM_MODEL = prevModel;
    if (prevThreshold === undefined) delete process.env.CONFIDENCE_THRESHOLD; else process.env.CONFIDENCE_THRESHOLD = prevThreshold;
  }
});

test('grounding replay: exact-02, exact-14, and exact-24 reject unsupported claims under fixed reviewer verdicts', () => {
  const exact02Passages = [
    { id: 1, title: 'Overview', section: 'Overview', text: 'NitroStack is a high-performance framework engineered for scalability and maintainability, with SDKs for TypeScript and Python.' },
    { id: 2, title: 'Bootstrap', section: 'Bootstrap / The @McpApp decorator', text: 'The @McpApp decorator configures your root application module, transport modes, and server metadata:' },
    { id: 3, title: 'Bootstrap', section: 'Bootstrap / Application entry point', text: 'const server = await McpApplicationFactory.create(AppModule);' },
  ];
  const exact02Draft = parseSupportedAnswer(JSON.stringify({
    claims: [
      { text: 'The TypeScript SDK provides a high-performance framework.', support: [{ id: 1, quote: 'NitroStack is a high-performance framework engineered for scalability and maintainability, with SDKs for TypeScript and Python.' }] },
      { text: 'The TypeScript SDK includes @McpApp for logging and transforms.', support: [{ id: 2, quote: 'The @McpApp decorator configures your root application module, transport modes, and server metadata:' }] },
      { text: 'The TypeScript SDK provides McpApplicationFactory with programmatic overrides.', support: [{ id: 3, quote: 'const server = await McpApplicationFactory.create(AppModule);' }] },
    ],
  }), exact02Passages);
  assert.ok(exact02Draft);
  const exact02Reviewed = reviewedAnswer(JSON.stringify({ supported: [true, false, false] }), exact02Draft.claims);
  assert.deepEqual(exact02Reviewed?.ids, [1]);

  const exact14Passages = [{ id: 1, title: 'Quickstart', section: 'Quickstart / Call your first tool', text: 'The response includes "expression": "15 + 3 = 18".' }];
  const exact14Draft = parseSupportedAnswer(JSON.stringify({
    claims: [{ text: 'The calculate tool takes two numbers and an operation, then returns an expression string.', support: [{ id: 1, quote: 'The response includes "expression": "15 + 3 = 18".' }] }],
  }), exact14Passages);
  assert.ok(exact14Draft);
  assert.equal(reviewedAnswer(JSON.stringify({ supported: [false] }), exact14Draft.claims), null);

  const exact24Passages = [{ id: 1, title: 'Dependency Injection', section: 'Dependency Injection / Two steps', text: 'First, mark the service as injectable and register it as a provider in its module:' }];
  const exact24Draft = parseSupportedAnswer(JSON.stringify({
    claims: [{ text: 'First, mark the service as injectable with @Injectable() and register it as a provider in its module.', support: [{ id: 1, quote: 'First, mark the service as injectable and register it as a provider in its module:' }] }],
  }), exact24Passages);
  assert.ok(exact24Draft);
  assert.equal(reviewedAnswer(JSON.stringify({ supported: [false] }), exact24Draft.claims), null);
});

test('coverage replay: semantic-16, multilingual-06, paraphrase-02, paraphrase-18, and exact-21 recover without breaking regressions', async () => {
  const prevModel = process.env.LLM_MODEL;
  process.env.LLM_MODEL = 'unit-test-model:free';
  try {
    // semantic-16: stored quote uses single \n before JSON block where passage has \n\n.
    const sem16Passages = [
      {
        id: 1, title: 'Bootstrap', section: 'Bootstrap / Prerequisites',
        text: '## Prerequisites\n\nNitroStack relies on TypeScript decorator metadata, so it needs reflect-metadata and two compiler options. Projects created with nitrostack-cli init already have both. Install the packages:\n\nnpm install @nitrostack/core reflect-metadata zod\n\nThen turn on decorator metadata in tsconfig.json:\n\n{\n  "compilerOptions": {\n    "experimentalDecorators": true,\n    "emitDecoratorMetadata": true,\n    "module": "NodeNext",\n    "moduleResolution": "NodeNext",\n    "target": "ES2022"\n  }\n}',
      },
      {
        id: 2, title: 'Bootstrap', section: 'Bootstrap / Application entry point',
        text: "Important\nimport 'reflect-metadata' must be the very first import in your entry file (src/index.ts). Without it, TypeScript decorators cannot persist runtime metadata.",
      },
    ];
    const sem16Draft = JSON.stringify({
      claims: [
        {
          text: 'Decorator metadata requires the reflect-metadata package and two TypeScript compiler options: experimentalDecorators and emitDecoratorMetadata set to true.',
          support: [
            { id: 1, quote: 'NitroStack relies on TypeScript decorator metadata, so it needs reflect-metadata and two compiler options.' },
            { id: 1, quote: 'Then turn on decorator metadata in tsconfig.json:\n{\n  "compilerOptions": {\n    "experimentalDecorators": true,\n    "emitDecoratorMetadata": true,\n    "module": "NodeNext",\n    "moduleResolution": "NodeNext",\n    "target": "ES2022"\n  }\n}' },
          ],
        },
        {
          text: 'The reflect-metadata import must be the very first import in the entry file (src/index.ts) for decorators to persist runtime metadata.',
          support: [{ id: 2, quote: "Important\nimport 'reflect-metadata' must be the very first import in your entry file (src/index.ts). Without it, TypeScript decorators cannot persist runtime metadata." }],
        },
      ],
    });
    const sem16Parsed = parseSupportedAnswer(sem16Draft, sem16Passages);
    assert.equal(sem16Parsed?.claims.length, 2);

    // multilingual-06: stored Hindi array draft has 2 ellipsized quotes and 5 valid verbatim quotes.
    const ml06Passages = [
      { id: 1, title: 'Overview', section: 'Overview', text: 'NitroStack is a high-performance framework engineered for scalability and maintainability, with SDKs for TypeScript and Python. It provides a robust architecture for developing MCP servers, offering advanced features such as dependency injection, modular organization, and type-safe tooling out of the box.' },
      { id: 4, title: 'How NitroStack works', section: 'How NitroStack works / The server starts', text: 'NitroStack reads the root module, follows its imports, and compiles and validates the dependency graph. It then creates every service, registers each @Tool, @Resource, and @Prompt, and runs the onModuleInit() hooks. If a dependency is missing, startup fails with an error instead of failing later during a request.' },
      { id: 5, title: 'How NitroStack works', section: 'How NitroStack works / During development', text: 'npm run dev compiles your code, watches for changes, and runs the server over STDIO, which is how NitroStudio and desktop clients start it. Saving a file recompiles the server, so new tools appear without a restart. When you are ready to ship, nitrostack-cli pack creates an optimized deployment zip.' },
      { id: 8, title: 'Bootstrap', section: 'Bootstrap / Spillover storage', text: 'To prevent oversized tool outputs from overflowing model context windows and exhausting Node.js heap memory, servers can configure default spillover storage:\n\nconst server = createServer({});\n\nWhen configured, NitroStack automatically exposes the built-in resource://data-spillover/{id} endpoint.' },
    ];
    const ml06Draft = JSON.stringify([
      { text: 'NitroStack एक उच्च-प्रदर्शन फ्रेमवर्क है।', support: [{ id: 1, quote: 'NitroStack is a high-performance framework engineered for scalability and maintainability, with SDKs for TypeScript and Python.' }] },
      { text: 'यह dependency injection प्रदान करता है।', support: [{ id: 1, quote: 'It provides a robust architecture for developing MCP servers, offering advanced features such as dependency injection, modular organization, and type-safe tooling out of the box.' }] },
      { text: 'सर्वर स्टार्टअप पर dependency graph को वैलिडेट करता है।', support: [{ id: 4, quote: 'NitroStack reads the root module, follows its imports, and compiles and validates the dependency graph. It then creates every service, registers each @Tool, @Resource, and @Prompt, and runs the onModuleInit() hooks.' }] },
      { text: 'अगर कोई dependency गुम है तो स्टार्टअप पर फेल हो जाता है।', support: [{ id: 4, quote: 'If a dependency is missing, startup fails with an error instead of failing later during a request.' }] },
      { text: 'डेवलपमेंट के दौरान npm run dev कोड कंपाइल करता है।', support: [{ id: 5, quote: 'npm run dev compiles your code, watches for changes, and runs the server over STDIO... Saving a file recompiles the server, so new tools appear without a restart.' }] },
      { text: 'प्रोडक्शन के लिए nitrostack-cli pack एक ऑप्टिमाइज्ड जिप बनाता है।', support: [{ id: 5, quote: 'When you are ready to ship, nitrostack-cli pack creates an optimized deployment zip.' }] },
      { text: 'Spillover स्टोरेज oversized आउटपुट हैंडल करता है।', support: [{ id: 8, quote: 'To prevent oversized tool outputs from overflowing model context windows and exhausting Node.js heap memory, servers can configure default spillover storage... When configured, NitroStack automatically exposes the built-in resource://data-spillover/{id} endpoint' }] },
    ]);
    const ml06Parsed = parseSupportedAnswer(ml06Draft, ml06Passages);
    assert.equal(ml06Parsed?.claims.length, 5);
    assert.ok(ml06Parsed?.claims.every(c => languageCompatible(c.text, 'Hindi')));

    // paraphrase-02: "organizations" question answered by Overview / Why NitroStack? ("For enterprise development ... large teams").
    const p02Passages = [{
      id: 1, title: 'Overview', section: 'Overview / Why NitroStack?',
      text: '## Why NitroStack?\n\nFor enterprise development. NitroStack enforces consistent patterns across large teams, is built on proven architectural patterns for long-term maintainability, and follows a security-first design with robust authentication and authorization mechanisms.',
    }];
    const p02Claims = [
      { text: 'NitroStack enforces consistent patterns across large teams.', support: [{ id: 1, quote: 'NitroStack enforces consistent patterns across large teams' }] },
      { text: 'NitroStack is built on proven architectural patterns for long-term maintainability.', support: [{ id: 1, quote: 'is built on proven architectural patterns for long-term maintainability' }] },
      { text: 'NitroStack follows a security-first design with robust authentication and authorization mechanisms.', support: [{ id: 1, quote: 'and follows a security-first design with robust authentication and authorization mechanisms' }] },
    ];
    assert.equal(claimsWithEvidenceForScope('What advantages does the framework claim for organizations that need consistent engineering practices?', p02Claims, p02Passages).length, 3);

    // paraphrase-18: fused "OrganizationTeams" matches orgScope without needing space.
    const p18Passages = [
      { id: 1, title: 'Cloud Overview', section: 'Cloud Overview / How NitroCloud is organized', text: 'OrganizationTeams, API keys, integrations, Studio, billing, usage, settings' },
      { id: 4, title: 'Cloud Overview', section: 'Cloud Overview / How NitroCloud is organized / Teams', text: '### Teams\nMembers, invitations, and requests.' },
    ];
    const p18Scoped = claimsWithEvidenceForScope(
      'What dashboard category is used for organization credentials and team access?',
      [{ text: 'The Teams dashboard category is used for organization credentials and team access.', support: [
        { id: 1, quote: 'OrganizationTeams, API keys, integrations, Studio, billing, usage, settings' },
        { id: 4, quote: '### Teams\nMembers, invitations, and requests.' },
      ] }],
      p18Passages,
    );
    assert.equal(p18Scoped.length, 1);
    assert.deepEqual(p18Scoped[0].support.map(s => s.id), [1]);

    // exact-21: drops @McpApp code example [1], keeps ServerStartOptions [4]; example-only still returns [].
    const ex21Passages = [
      { id: 1, title: 'Bootstrap', section: 'Bootstrap / The @McpApp decorator', text: 'transport: {\n  http: {\n    port: 3000,\n  },\n}' },
      { id: 4, title: 'Bootstrap', section: 'Bootstrap / ServerStartOptions', text: 'PropertyTypeDefaultDescriptiontransport...portnumber3000Port for HTTP listeners.' },
    ];
    const ex21Draft = [{
      text: 'The default NitroStack HTTP port is 3000.',
      support: [
        { id: 1, quote: 'port: 3000,' },
        { id: 4, quote: 'portnumber3000Port for HTTP listeners.' },
      ],
    }];
    const ex21Scoped = claimsWithEvidenceForScope('What is the default NitroStack HTTP port?', ex21Draft, ex21Passages);
    assert.equal(ex21Scoped.length, 1);
    assert.deepEqual(ex21Scoped[0].support.map(s => s.id), [4]);
    assert.equal(claimsWithEvidenceForScope('What is the default NitroStack HTTP port?', [{ text: ex21Draft[0].text, support: [ex21Draft[0].support[0]] }], ex21Passages).length, 0);
    assert.equal(claimsWithEvidenceForScope(
      'What is the default NitroStack HTTP port?',
      [{ text: 'The default NitroStack HTTP port is 3000.', support: [{ id: 1, quote: 'port | number | 3000 | Port for HTTP listeners.' }] }],
      [{ id: 1, title: 'Bootstrap', section: 'Bootstrap / ServerStartOptions', text: 'Property | Type | Default | Description\nport | number | 3000 | Port for HTTP listeners.' }],
    ).length, 1);

    // Passing case replay regression (exact-25 & multilingual-07 via answerFromRetrieval saved cache, 0 network calls).
    const ex25Retrieval = makeRetrieval([{
      id: 'c-22', docId: 'd-chg', title: 'Changelog', url: 'https://docs.nitrostack.ai/docs/changelog',
      section: 'Changelog / Project names flow through new projects',
      text: "nitrostack-cli init now writes your project name into the scaffolded server's name and into the widget package's name, so a new project no longer starts with the template's names.",
      confidence: 0.79,
    }]);
    const ex25Draft = JSON.stringify({ claims: [{
      text: "nitrostack-cli init now writes the project name into the scaffolded server's name and into the widget package's name, so a new project no longer starts with the template's names.",
      support: [{ id: 1, quote: "nitrostack-cli init now writes your project name into the scaffolded server's name and into the widget package's name, so a new project no longer starts with the template's names." }],
    }] });
    const ex25Expected = "nitrostack-cli init now writes the project name into the scaffolded server's name and into the widget package's name, so a new project no longer starts with the template's names. [1]";
    const ex25Out = await answerFromRetrieval(
      replayIdentity, searchInput({ query: 'What does the Project names flow through new projects update change?', topK: 10 }),
      ex25Retrieval, 'unit-test-model:free',
      { draft: ex25Draft, previous: { verdict: JSON.stringify({ supported: [true] }), answer: ex25Expected } },
    );
    assert.equal(ex25Out.answer, ex25Expected);
    assert.deepEqual(ex25Out.citations.map(c => c.chunkId), ['c-22']);
  } finally {
    if (prevModel === undefined) delete process.env.LLM_MODEL; else process.env.LLM_MODEL = prevModel;
  }
});
