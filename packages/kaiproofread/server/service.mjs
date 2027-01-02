/**
 * Local-only KaiProofread HTTP adapter. No provider calls, no database, no
 * request text logs. Production ingress, distributed quotas and TLS are not
 * part of this reference service.
 */
import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { contextualThesaurus, reviewInflectedAlternatives, previewSafeCorrections, proofread, planFixes, applyPlan, detectLanguage, ENGINE_VERSION, MODERN_VOCABULARY_COUNTS, englishVariantFor, TONE_GOALS, normaliseSemanticWord, createLegacySemanticLexicon, PRINCETON_SEMANTIC_SOURCE, professionalInfo, lookupProfessional, searchProfessional, findProfessionalTerms, contextualProfessional, createDictionaryConnect, contextualGrammarFindings, localRewrite, LOCAL_REWRITE_STYLES, LOCAL_REWRITE_MAX_CHARS } from '../dist/index.js';

const LIMITS = Object.freeze({ textUtf16: 20_000, bodyBytes: 128 * 1024, findings: 200,
  acceptedWords: 128, requestsPerMinute: 60, charactersPerMinute: 120_000 });
/** Every response says where the work happened (Phase 11): this reference server is always local. */
const EXECUTION_MODE = 'local-service';
const FIX_MODES = new Set(['all', 'grammar', 'spelling']);
const GROUPS = ['grammar', 'spelling', 'punctuation', 'clarity', 'tone'];
const TEXT_ROUTES = new Set(['/v1/proofread', '/v1/autocorrect', '/v1/correct', '/v1/language', '/v1/readability', ...GROUPS.map(x => '/v1/' + x)]);
const LEXICAL_ROUTES = new Set(['/v1/thesaurus', '/v1/definitions', '/v1/lexicon']);
const CATALOG_ROUTES = new Set(['/v1/vocabulary', '/v1/predict', '/v1/next']);
const PROFESSIONAL_ROUTES = new Set(['/v1/professional/lookup','/v1/professional/search','/v1/professional/analyse','/v1/professional/context']);
const PROFESSIONAL_INFO = professionalInfo();
const PACK_IDS = new Set(PROFESSIONAL_INFO.packs.map(p=>p.id));
const TONES = new Set(TONE_GOALS.map(x => x.id));
const digest = s => createHash('sha256').update(s).digest();
const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const owns = (obj, key) => Object.hasOwn(obj, key);
const validWord = w => typeof w === 'string' && /^[\p{L}][\p{L}'’-]{0,39}$/u.test(w);
const fail = (status, code) => { throw Object.assign(new Error(code), { status, code }); };

function validateText(body) {
  if (!isObject(body) || Object.keys(body).some(k => !['text', 'language', 'tone', 'style', 'checks', 'limit', 'accepted', 'fix'].includes(k))) fail(400, 'invalid_request');
  if (typeof body.text !== 'string') fail(400, 'invalid_text');
  if (body.text.length > LIMITS.textUtf16) fail(413, 'text_too_large');
  if (owns(body, 'language') && (typeof body.language !== 'string' || !/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,3}$/i.test(body.language))) fail(400, 'invalid_language');
  if (owns(body, 'tone') && !TONES.has(body.tone)) fail(400, 'invalid_tone');
  if (owns(body, 'style') && (typeof body.style !== 'string' || body.style.length > 40)) fail(400, 'invalid_style');
  if (owns(body, 'checks') && (!isObject(body.checks) || Object.entries(body.checks).some(([k, v]) => !GROUPS.includes(k) || typeof v !== 'boolean'))) fail(400, 'invalid_checks');
  if (owns(body, 'limit') && (!Number.isInteger(body.limit) || body.limit < 1 || body.limit > LIMITS.findings)) fail(400, 'invalid_limit');
  if (owns(body, 'accepted') && (!Array.isArray(body.accepted) || body.accepted.length > LIMITS.acceptedWords || !body.accepted.every(validWord))) fail(400, 'invalid_accepted');
}
function validateCatalog(body, isPrediction) {
  const key = isPrediction ? 'prefix' : 'word';
  const fields = isPrediction ? [key, 'language', 'limit', 'includeExtended', 'previous', 'corpus', 'includeExact', 'frequencyRank', 'contextualRank', 'following'] : [key];
  if (!isObject(body) || Object.keys(body).some(k => !fields.includes(k)) ||
      typeof body[key] !== 'string' || !/^[A-Za-z]+(?:['’-][A-Za-z]+)*$/.test(body[key].trim()) ||
      body[key].trim().length > 40 || (isPrediction && body[key].trim().length < 2)) fail(400, 'invalid_catalog_request');
  if (owns(body, 'language') && !['en-GB', 'en-US'].includes(body.language)) fail(400, 'invalid_language');
  if (owns(body, 'limit') && (!Number.isInteger(body.limit) || body.limit < 1 || body.limit > 20)) fail(400, 'invalid_limit');
  if (owns(body, 'includeExtended') && typeof body.includeExtended !== 'boolean') fail(400, 'invalid_include_extended');
  if (owns(body, 'corpus') && typeof body.corpus !== 'boolean') fail(400, 'invalid_corpus');
  if (owns(body, 'frequencyRank') && typeof body.frequencyRank !== 'boolean') fail(400, 'invalid_frequency_rank');
  if (owns(body, 'includeExact') && typeof body.includeExact !== 'boolean') fail(400, 'invalid_include_exact');
  if (owns(body, 'contextualRank') && typeof body.contextualRank !== 'boolean') fail(400, 'invalid_contextual_rank');
  if (owns(body, 'previous') && !validPrevious(body.previous, body.contextualRank === true)) fail(400, 'invalid_context');
  validateFollowing(body);
}
const validPrevious = (value, adaptive = false) => typeof value === 'string' && !/[\r\n]/.test(value) &&
  value.trim().length <= (adaptive ? 120 : 80) &&
  (adaptive ? /^[A-Za-z]+(?:['’-][A-Za-z]+)*(?: [A-Za-z]+(?:['’-][A-Za-z]+)*){0,3}$/ : /^[A-Za-z]+(?:['’-][A-Za-z]+)*(?: [A-Za-z]+(?:['’-][A-Za-z]+)*)?$/).test(value.trim());
function validateFollowing(body){
  if (!owns(body,'following')) return;
  if(body.contextualRank!==true||!validPrevious(body.previous,true)||
    !/^[A-Za-z]{1,32}$/.test(body.previous.trim().split(' ').at(-1))||
    typeof body.following!=='string'||body.following.length>32||/[\r\n]/.test(body.following)||
    !/^[A-Za-z]{1,32}$/.test(body.following.trim())) fail(400,'invalid_following');
}
function validateNext(body) {
  if (!isObject(body) || Object.keys(body).some(k=>!['previous','language','limit','corpus','contextualRank','following'].includes(k)) ||
      !validPrevious(body.previous, body.contextualRank === true)) fail(400, 'invalid_context');
  if (owns(body, 'language') && !['en-GB','en-US'].includes(body.language)) fail(400,'invalid_language');
  if (owns(body, 'limit') && (!Number.isInteger(body.limit) || body.limit < 1 || body.limit > 20)) fail(400,'invalid_limit');
  if (owns(body, 'corpus') && typeof body.corpus !== 'boolean') fail(400, 'invalid_corpus');
  if (owns(body, 'contextualRank') && typeof body.contextualRank !== 'boolean') fail(400, 'invalid_contextual_rank');
  validateFollowing(body);
}
function validateWord(body, contextual = false) {
  if (!isObject(body) || Object.keys(body).some(k => !(contextual ? ['word','context','at','language'] : ['word']).includes(k)) || typeof body.word !== 'string' ||
      !/^[A-Za-z][A-Za-z'’]{0,39}$/.test(body.word.trim())) fail(400, 'invalid_word');
  if (owns(body,'language') && (!contextual || !['en-GB','en-US'].includes(body.language))) fail(400,'invalid_language');
  if (owns(body,'context') || owns(body,'at')) {
    if (!contextual || typeof body.context !== 'string' || body.context.length > 1600 ||
      !Number.isInteger(body.at) || body.at < 0 ||
      body.context.slice(body.at,body.at+body.word.trim().length).toLowerCase() !== body.word.trim().toLowerCase()) fail(400,'invalid_context');
  }
}

function validateSemantic(body) {
  if (!isObject(body) || Object.keys(body).some(k => !['word','context','partOfSpeech','limit'].includes(k)) ||
      typeof body.word !== 'string' || !normaliseSemanticWord(body.word)) fail(400,'invalid_word');
  if (owns(body,'context') && (typeof body.context !== 'string' || body.context.length > 512)) fail(400,'invalid_context');
  if (owns(body,'partOfSpeech') && !['n','v','a','r'].includes(body.partOfSpeech)) fail(400,'invalid_part_of_speech');
  if (owns(body,'limit') && (!Number.isInteger(body.limit) || body.limit < 1 || body.limit > 30)) fail(400,'invalid_limit');
}

function validateProfessional(body, path) {
  const analyse = path === '/v1/professional/analyse', search = path === '/v1/professional/search';
  const context = path === '/v1/professional/context';
  const key = analyse ? 'text' : search || context ? 'prefix' : 'term';
  const fields = [key,'pack','language',...(analyse || search || context ? ['limit'] : []),...(context ? ['context'] : [])];
  if (!isObject(body) || Object.keys(body).some(k=>!fields.includes(k)) || typeof body[key] !== 'string') fail(400,'invalid_professional_request');
  if (analyse) {
    if (body.text.length > LIMITS.textUtf16) fail(413,'text_too_large');
  } else if (!(search && body.pack && body.prefix.trim() === '') && !normaliseSemanticWord(body[key])) fail(400,'invalid_term');
  if (body[key].length > (analyse ? LIMITS.textUtf16 : 80)) fail(400,'invalid_term');
  if (owns(body,'pack') && !PACK_IDS.has(body.pack)) fail(400,'invalid_pack');
  if (owns(body,'language') && !['en-GB','en-US'].includes(body.language)) fail(400,'invalid_language');
  if (owns(body,'limit') && (!Number.isInteger(body.limit) || body.limit < 1 || body.limit > (analyse ? 200 : 50))) fail(400,'invalid_limit');
  if (context && (typeof body.context !== 'string' || body.context.length > 2000 || body.prefix.trim().length < 2)) fail(400,'invalid_context');
  if (search && !body.pack && body.prefix.trim().length < 2) fail(400,'invalid_prefix');
  return key;
}

async function readJson(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) fail(415, 'json_required');
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > LIMITS.bodyBytes) fail(413, 'body_too_large');
  const chunks = [];
  let count = 0;
  // Do not destroy the socket on overflow: send a 413 and close the connection.
  // The normal HTTP server's request timeout bounds slow uploads.
  const bytes = await new Promise((resolve, reject) => {
    req.on('data', chunk => {
      count += chunk.length;
      if (count > LIMITS.bodyBytes) {
        req.pause();
        reject(Object.assign(new Error('body_too_large'), { status: 413, code: 'body_too_large' }));
      } else chunks.push(chunk);
    });
    req.once('end', () => resolve(Buffer.concat(chunks)));
    req.once('error', reject);
    req.once('aborted', () => reject(new Error('aborted')));
  });
  try { return JSON.parse(bytes.toString('utf8')); } catch { fail(400, 'invalid_json'); }
}

function respond(res, status, value, extra = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-kai-execution-mode': EXECUTION_MODE, ...extra });
  res.end(JSON.stringify(value));
}

/** The server is deliberately bound by start.mjs to loopback only. */
export function createKaiProofreadServer({ apiKey, dictionaries, rank, thesaurus, catalog, catalogInfo, semantic, semanticInfo, glossaries, clock = Date.now }) {
  if (typeof apiKey !== 'string' || apiKey.length < 32 || /\s/.test(apiKey)) throw new Error('A non-whitespace API key of at least 32 characters is required.');
  if (!dictionaries?.['en-GB'] || !dictionaries?.['en-US'] || typeof thesaurus?.lookUp !== 'function') throw new Error('Local dictionaries and thesaurus required.');
  if (semantic && (typeof semantic.lookup !== 'function' || !semanticInfo?.id)) throw new Error('Semantic loader and source metadata required.');
  const lexical = semantic ?? createLegacySemanticLexicon(thesaurus);
  const dictionaryConnect = createDictionaryConnect({semantic:lexical,semanticSource:semanticInfo ?? PRINCETON_SEMANTIC_SOURCE,catalog,glossaries});
  const expected = digest(apiKey);
  let windowStart = clock(), requests = 0, chars = 0;
  function meter(length) {
    const now = clock();
    if (now - windowStart >= 60_000 || now < windowStart) { windowStart = now; requests = 0; chars = 0; }
    if (requests >= LIMITS.requestsPerMinute || chars + length > LIMITS.charactersPerMinute) fail(429, 'rate_limited');
    requests += 1;
    chars += length;
  }
  const server = createServer({ requestTimeout: 15_000, headersTimeout: 10_000, keepAliveTimeout: 5_000 }, async (req, res) => {
    try {
      const path = req.url;
      if (req.method === 'GET' && path === '/v1/health') return respond(res, 200, { status: 'ok', engine: 'kaiproofread@' + ENGINE_VERSION });
      const auth = req.headers.authorization;
      if (typeof auth !== 'string' || !auth.startsWith('Bearer ') || !timingSafeEqual(digest(auth.slice(7)), expected))
        return respond(res, 401, { error: 'unauthorized' }, { 'www-authenticate': 'Bearer', connection: 'close' });
      if (path === '/v1/capabilities') {
        if (req.method !== 'GET') return respond(res, 405, { error: 'method_not_allowed' }, { allow: 'GET' });
        return respond(res, 200, {
          engine: 'kaiproofread@' + ENGINE_VERSION, mode: 'local-reference', executionMode: EXECUTION_MODE, externalProviders: false, localRewrite:{mode:'local-phrase-preview',styles:LOCAL_REWRITE_STYLES,maxChars:LOCAL_REWRITE_MAX_CHARS},
          dictionaryLanguages: ['en-GB', 'en-US'], modernVocabulary:MODERN_VOCABULARY_COUNTS, semanticLexicon: semanticInfo ?? PRINCETON_SEMANTIC_SOURCE, professionalLexicon: PROFESSIONAL_INFO, dictionaryConnect: {externalApiEnabled:false,localGlossaryCount:dictionaryConnect.sources().localGlossaries.length}, contextualIntelligence:{mode:'review-only-rules',maxPhraseWords:4,neural:false,completionConfigured:!!catalog}, endpoints: [...TEXT_ROUTES, ...LEXICAL_ROUTES, '/v1/professional/packs', ...PROFESSIONAL_ROUTES, '/v1/dictionary/sources','/v1/dictionary/lookup','/v1/context/analyse', '/v1/rewrite', ...(catalog ? [...CATALOG_ROUTES,'/v1/context/complete'] : [])],
          ...(catalog && catalogInfo ? { vocabularyCatalog: catalogInfo } : {}),
          limits: LIMITS, notes: ['English rule checks; other languages receive readability only.',
            'Definitions and thesaurus use local WordNet data. Semantic lookup ranks senses using bounded lexical overlap; no auto-correction or external calls.', 'Autocorrect returns a spelling-only preview; next-word suggestions are curated, not neural.', 'No neural rewriting or summarisation.']
        });
      }
      if (path === '/v1/professional/packs') {
        if (req.method !== 'GET') return respond(res,405,{error:'method_not_allowed'},{allow:'GET'});
        meter(0);
        return respond(res,200,{engine:'kaiproofread@'+ENGINE_VERSION,...PROFESSIONAL_INFO});
      }
      if (path === '/v1/dictionary/sources') {
        if (req.method !== 'GET') return respond(res,405,{error:'method_not_allowed'},{allow:'GET'});
        meter(0);
        return respond(res,200,{engine:'kaiproofread@'+ENGINE_VERSION,...dictionaryConnect.sources()});
      }
      if (path !== '/v1/dictionary/lookup' && path !== '/v1/context/analyse' && path !== '/v1/rewrite' && !(catalog && path === '/v1/context/complete') && !TEXT_ROUTES.has(path) && !PROFESSIONAL_ROUTES.has(path) && !LEXICAL_ROUTES.has(path) && !(catalog && CATALOG_ROUTES.has(path))) return respond(res, 404, { error: 'not_found' });
      if (req.method !== 'POST') return respond(res, 405, { error: 'method_not_allowed' }, { allow: 'POST' });
      const body = await readJson(req);
      if (path === '/v1/rewrite') {
        if (!isObject(body)||Object.keys(body).some(k=>!['text','language','style'].includes(k))||
          typeof body.text!=='string'||!body.text.trim()||!LOCAL_REWRITE_STYLES.includes(body.style)) fail(400,'invalid_rewrite_request');
        if(body.text.length>LOCAL_REWRITE_MAX_CHARS)fail(413,'text_too_large');
        if(owns(body,'language')&&(typeof body.language!=='string'||!/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,3}$/i.test(body.language)))fail(400,'invalid_language');
        meter(body.text.length);
        const result=localRewrite(body.text,body.style,body.language);
        return respond(res,200,{...result,engine:'kaiproofread@'+ENGINE_VERSION,executionMode:EXECUTION_MODE});
      }
      if (path === '/v1/context/analyse') {
        if(!isObject(body)||Object.keys(body).some(k=>!['text','language','limit'].includes(k))||typeof body.text!=='string')fail(400,'invalid_context_request');
        if(body.text.length>LIMITS.textUtf16)fail(413,'text_too_large');
        if(owns(body,'language')&&(typeof body.language!=='string'||!/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,3}$/i.test(body.language)))fail(400,'invalid_language');
        if(owns(body,'limit')&&(!Number.isInteger(body.limit)||body.limit<1||body.limit>LIMITS.findings))fail(400,'invalid_limit');
        meter(body.text.length);
        const language=body.language??'en-GB';
        return respond(res,200,{engine:'kaiproofread@'+ENGINE_VERSION,language,mode:'review-only',findings:contextualGrammarFindings(body.text,{language,limit:body.limit})});
      }
      if (path === '/v1/context/complete') {
        if(!isObject(body)||Object.keys(body).some(k=>!['previous','prefix','language','limit'].includes(k))||
          typeof body.previous!=='string'||body.previous.trim().length>120||!/^[A-Za-z]+(?:['’-][A-Za-z]+)*(?: [A-Za-z]+(?:['’-][A-Za-z]+)*){0,3}$/.test(body.previous.trim()))fail(400,'invalid_context_request');
        if(owns(body,'prefix')&&(typeof body.prefix!=='string'||body.prefix.trim().length>40||!/^[A-Za-z]+(?:['’-][A-Za-z]+)*$/.test(body.prefix.trim())))fail(400,'invalid_prefix');
        if(owns(body,'language')&&!['en-GB','en-US'].includes(body.language))fail(400,'invalid_language');
        if(owns(body,'limit')&&(!Number.isInteger(body.limit)||body.limit<1||body.limit>20))fail(400,'invalid_limit');
        meter(body.previous.length+(body.prefix?.length??0));
        const result=await catalog.contextualNext(body.previous,{prefix:body.prefix,language:body.language,limit:body.limit});
        return respond(res,200,{engine:'kaiproofread@'+ENGINE_VERSION,...result});
      }
      if (path === '/v1/dictionary/lookup') {
        if (!isObject(body) || Object.keys(body).some(k=>!['term','language','limit'].includes(k)) ||
            typeof body.term !== 'string' || !normaliseSemanticWord(body.term)) fail(400,'invalid_dictionary_request');
        if (owns(body,'language') && !['en-GB','en-US'].includes(body.language)) fail(400,'invalid_language');
        if (owns(body,'limit') && (!Number.isInteger(body.limit) || body.limit < 1 || body.limit > 20)) fail(400,'invalid_limit');
        meter(body.term.length);
        const result = await dictionaryConnect.lookup(body.term,body.language,body.limit);
        return respond(res,200,{engine:'kaiproofread@'+ENGINE_VERSION,...result});
      }
      if (PROFESSIONAL_ROUTES.has(path)) {
        const key = validateProfessional(body,path);
        meter(body[key].length + (body.context?.length ?? 0));
        const options = {pack:body.pack,language:body.language,limit:body.limit};
        const envelope = {engine:'kaiproofread@'+ENGINE_VERSION,mode:'curated-reference-only'};
        if (key === 'text') return respond(res,200,{...envelope,matches:findProfessionalTerms(body.text,options)});
        if (path === '/v1/professional/context') return respond(res,200,{...envelope,...contextualProfessional(body.prefix,body.context,options)});
        if (key === 'prefix') return respond(res,200,{...envelope,entries:searchProfessional(body.prefix,options)});
        const entries = lookupProfessional(body.term,options);
        if (!entries.length) return respond(res,404,{error:'term_not_found'});
        return respond(res,200,{...envelope,entries});
      }
      if (catalog && CATALOG_ROUTES.has(path)) {
        if (path === '/v1/next') {
          validateNext(body);
          meter(body.previous.length + (body.following?.length ?? 0));
          const suggestions = await catalog.next(body.previous, {language:body.language,limit:body.limit,corpus:body.corpus,contextualRank:body.contextualRank,following:body.following});
          return respond(res, 200, {engine:'kaiproofread@'+ENGINE_VERSION,mode:body.following ? 'two-sided-context-next-word' : body.contextualRank ? 'adaptive-context-next-word' : body.corpus ? 'corpus-assisted-next-word' : 'curated-next-word',suggestions});
        }
        const prediction = path === '/v1/predict';
        validateCatalog(body, prediction);
        meter(body[prediction ? 'prefix' : 'word'].length + (body.previous?.length ?? 0)+(body.following?.length ?? 0));
        if (prediction) {
          const suggestions = await catalog.complete(body.prefix, { language: body.language, limit: body.limit, includeExtended: body.includeExtended, previous:body.previous, corpus:body.corpus, includeExact:body.includeExact, frequencyRank:body.frequencyRank, contextualRank:body.contextualRank,following:body.following });
          return respond(res, 200, { engine: 'kaiproofread@' + ENGINE_VERSION, mode: body.following ? 'two-sided-context-prefix' : body.contextualRank ? 'adaptive-context-prefix' : body.frequencyRank ? 'frequency-ranked-prefix' : body.corpus ? 'corpus-assisted-prefix' : body.previous ? 'context-ranked-prefix' : 'prefix', suggestions });
        }
        const entry = await catalog.lookup(body.word);
        if (!entry) return respond(res, 404, { error: 'word_not_found' });
        return respond(res, 200, { engine: 'kaiproofread@' + ENGINE_VERSION, ...entry });
      }
      if (path === '/v1/lexicon') {
        validateSemantic(body);
        meter(body.word.length + (body.context?.length ?? 0));
        const result = await lexical.lookup(body.word, {context:body.context,partOfSpeech:body.partOfSpeech,limit:body.limit});
        if (!result) return respond(res,404,{error:'word_not_found'});
        return respond(res,200,{engine:'kaiproofread@'+ENGINE_VERSION,...result});
      }
      if (LEXICAL_ROUTES.has(path)) {
        validateWord(body,path === '/v1/thesaurus');
        meter(body.word.length + (body.context?.length ?? 0));
        const entry = await thesaurus.lookUp(body.word);
        if (!entry) return respond(res, 404, { error: 'word_not_found' });
        const result = body.context === undefined ? null : await contextualThesaurus(entry,body.word.trim(),body.context,body.at);
        const ordered = result?.entry ?? entry;
        const inflectedAlternatives = body.language && catalog ? await reviewInflectedAlternatives(ordered,body.word.trim(),async word=>(await catalog.lookup(word))?.dictionaryLanguages.includes(body.language)??false) : undefined;
        return respond(res, 200, { engine: 'kaiproofread@' + ENGINE_VERSION, ...ordered, ...(result?{contextMatch:result.contextMatch,contextEvidence:result.contextEvidence,contextSource:result.contextSource,usedAs:result.usedAs}:{}),...(inflectedAlternatives?{inflectedAlternatives}:{}) });
      }
      validateText(body);
      meter(body.text.length);
      const language = body.language ?? 'en-GB';
      const variant = englishVariantFor(language);
      const dictionary = variant ? dictionaries[variant] : (/^en$/i.test(language) ? dictionaries['en-GB'] : undefined);
      const group = path.slice('/v1/'.length);
      if (group === 'language') return respond(res, 200, { engine: 'kaiproofread@' + ENGINE_VERSION, mode: 'common-word-statistics', ...detectLanguage(body.text) });
      if (group === 'correct') {
        const fix = body.fix ?? 'all';
        if (!FIX_MODES.has(fix)) return respond(res, 400, { error: 'invalid_fix' });
        const found = proofread(body.text, { language, dictionary, rank, limit: LIMITS.findings, accepted: body.accepted });
        const plan = planFixes(body.text, found.findings, fix);
        return respond(res, 200, { engine: found.engine, language: found.language, mode: 'sure-fixes-only', fix,
          correctedText: applyPlan(body.text, plan.fixes), fixes: plan.fixes, held: plan.held, heldReasons: plan.reasons });
      }
      if (group === 'autocorrect') {
        return respond(res,200,previewSafeCorrections(body.text,{language,dictionary,rank,
          checks:body.checks, tone:body.tone, style:body.style, limit:body.limit, accepted:body.accepted}));
      }
      const checks = group === 'proofread' ? body.checks :
        Object.fromEntries(GROUPS.map(g => [g, group === g]));
      const result = proofread(body.text, { language, checks, dictionary, rank,
        tone: body.tone, style: body.style, limit: body.limit, accepted: body.accepted });
      return respond(res, 200, result);
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 500;
      const code = status === 500 ? 'internal_error' : error.code;
      if (!res.headersSent && !res.destroyed) respond(res, status, { error: code },
        status === 429 ? { 'retry-after': '60' } : status === 413 ? { connection: 'close' } : {});
    }
  });
  return server;
}
