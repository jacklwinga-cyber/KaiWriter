/** KaiDocs local engine — no web server, authentication, persistence or network dependencies. */
export { discoverFormFields } from './forms/discover';
export { applyFormFill } from './forms/apply';
export { validateFillPlan, validateFieldChange, valuesEqual } from './forms/validate';
export { FORM_MAX_BYTES, FORM_MAX_PAGES, FORM_WORKER_TIMEOUT_MS } from './forms/limits';
export type { FormDiscoverResult, FormFieldChange, FormFieldDescriptor, FormFillPlan, SafeFormFieldDescriptor } from './forms/types';
export type { FormApplyResult } from './forms/apply';
export { discoverAuthoringSource } from './forms/author-preflight';
export { applyFormAuthor } from './forms/author-apply';
export { validateAuthoringDocument } from './forms/author-validate';
export type { AuthoringDocument, AuthoringField, AuthoringWidget, AuthoringSource, AuthorApplyResult } from './forms/author-types';
export { applyPageLayout, inspectProductionSource, validatePageLayout, hasPageLayout, verifyProductionOutput } from './page-production/layout';
export type { PageLayoutOptions, Paper } from './page-production/layout';
