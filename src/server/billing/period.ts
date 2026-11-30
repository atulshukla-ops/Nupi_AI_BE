/**
 * Budget periods. Months and days start at midnight in the business time zone,
 * whatever clock the database server uses. This file imports nothing, so any
 * module can use these SQL fragments while it is still loading.
 */
export const BUSINESS_TZ = /^[A-Za-z_]+\/[A-Za-z_]+$/.test(process.env.BUSINESS_TZ ?? "") ? process.env.BUSINESS_TZ! : "Asia/Kolkata";
/** SQL: today's date in the business zone. */
export const TODAY = `(now() AT TIME ZONE '${BUSINESS_TZ}')::date`;
/** SQL: first day of the current month in the business zone. */
export const MONTH_START = `date_trunc('month', now() AT TIME ZONE '${BUSINESS_TZ}')::date`;
/** SQL: the instant today began in the business zone. */
export const DAY_START = `(date_trunc('day', now() AT TIME ZONE '${BUSINESS_TZ}') AT TIME ZONE '${BUSINESS_TZ}')`;
