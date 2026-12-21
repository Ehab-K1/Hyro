// What Hyro can honestly do on each application platform. The interface reads this,
// so nothing is advertised as working until it has been built and tested.
export type Level = 'live' | 'tested_on_mock' | 'user_assisted' | 'not_built' | 'not_permitted';

export type Capability = {
  name: string;
  discovery: Level; formPreparation: Level; accountCreation: Level; sessionReuse: Level;
  documentUpload: Level; automatedSubmission: Level; assistedSubmission: Level; statusTracking: Level;
  /** Hosts the isolated browser may reach for this platform (application page + its own assets). */
  allowedHosts: string[];
  notes: string;
};

export const REGISTRY: Record<string, Capability> = {
  greenhouse: {
    name: 'Greenhouse', discovery: 'live', formPreparation: 'tested_on_mock', accountCreation: 'not_permitted', sessionReuse: 'not_permitted',
    documentUpload: 'tested_on_mock', automatedSubmission: 'tested_on_mock', assistedSubmission: 'tested_on_mock', statusTracking: 'not_built',
    allowedHosts: ['job-boards.greenhouse.io', 'boards.greenhouse.io', 'boards-api.greenhouse.io', 'job-boards.cdn.greenhouse.io', 'grnhse-ui.s3.amazonaws.com', 'fonts.googleapis.com', 'fonts.gstatic.com'],
    notes: 'Public form with no account. Employers that add a human check (CAPTCHA) are handed to you to finish.',
  },
  lever: {
    name: 'Lever', discovery: 'live', formPreparation: 'not_built', accountCreation: 'not_permitted', sessionReuse: 'not_permitted',
    documentUpload: 'not_built', automatedSubmission: 'not_built', assistedSubmission: 'user_assisted', statusTracking: 'not_built',
    allowedHosts: ['jobs.lever.co', 'api.lever.co'], notes: 'Hyro prepares everything and opens the form for you. Automatic filling is next on the roadmap.',
  },
  ashby: {
    name: 'Ashby', discovery: 'live', formPreparation: 'not_built', accountCreation: 'not_permitted', sessionReuse: 'not_permitted',
    documentUpload: 'not_built', automatedSubmission: 'not_built', assistedSubmission: 'user_assisted', statusTracking: 'not_built',
    allowedHosts: ['jobs.ashbyhq.com', 'api.ashbyhq.com'], notes: 'Hyro prepares everything and opens the form for you.',
  },
  workday: {
    name: 'Workday', discovery: 'live', formPreparation: 'not_built', accountCreation: 'user_assisted', sessionReuse: 'not_permitted',
    documentUpload: 'not_built', automatedSubmission: 'not_permitted', assistedSubmission: 'user_assisted', statusTracking: 'not_built',
    allowedHosts: [], notes: 'Needs an account per employer. Hyro asks you first, then you create it yourself with your password manager.',
  },
  linkedin: {
    name: 'LinkedIn', discovery: 'not_permitted', formPreparation: 'not_permitted', accountCreation: 'not_permitted', sessionReuse: 'not_permitted',
    documentUpload: 'not_permitted', automatedSubmission: 'not_permitted', assistedSubmission: 'user_assisted', statusTracking: 'not_permitted',
    allowedHosts: [], notes: "LinkedIn's terms prohibit automated access. Hyro finds the employer's own posting where possible.",
  },
  other: {
    name: 'Other career sites', discovery: 'live', formPreparation: 'not_built', accountCreation: 'user_assisted', sessionReuse: 'not_permitted',
    documentUpload: 'not_built', automatedSubmission: 'not_built', assistedSubmission: 'user_assisted', statusTracking: 'not_built',
    allowedHosts: [], notes: 'Hyro prepares the package and answers; you submit.',
  },
};

export const canAutoFill = (platform?: string | null) => ['tested_on_mock', 'live'].includes(REGISTRY[platform ?? 'other']?.formPreparation ?? 'not_built');
