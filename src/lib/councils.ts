/**
 * State Medical Council list and per-council registration number formats.
 *
 * Kept in its own module because two screens need them: the owner's "Add
 * doctor" form and the one-screen clinic setup, where a doctor who works alone
 * enters their own registration number before they ever see the dashboard.
 */

export const COUNCILS = [
  'Andhra Pradesh Medical Council',
  'Arunachal Pradesh Medical Council',
  'Assam Medical Council',
  'Bihar Medical Council',
  'Chhattisgarh Medical Council',
  'Delhi Medical Council',
  'Goa Medical Council',
  'Gujarat Medical Council',
  'Haryana Medical Council',
  'Himachal Pradesh Medical Council',
  'Jammu & Kashmir Medical Council',
  'Jharkhand Medical Council',
  'Karnataka Medical Council',
  'Kerala Medical Council',
  'Madhya Pradesh Medical Council',
  'Maharashtra Medical Council',
  'Manipur Medical Council',
  'Meghalaya Medical Council',
  'Mizoram Medical Council',
  'Nagaland Medical Council',
  'Odisha Medical Council',
  'Puducherry Medical Council',
  'Punjab Medical Council',
  'Rajasthan Medical Council',
  'Sikkim Medical Council',
  'Tamil Nadu Medical Council',
  'Telangana State Medical Council',
  'Tripura Medical Council',
  'Uttar Pradesh Medical Council',
  'Uttarakhand Medical Council',
  'West Bengal Medical Council',
  'Dental Council of India',
  'National Medical Commission (NMC)',
  'Other / not listed',
];

/**
 * Registration numbers are NOT one national format — each State Medical Council
 * issues its own, and the shape differs (DMC/R/12345, G-12345, 12345, HN1234…).
 * The example placeholder therefore follows the selected council instead of
 * pretending there is a single format.
 */
export const REG_NO_EXAMPLE: Record<string, string> = {
  'Andhra Pradesh Medical Council': 'APMC/FMR/123456',
  'Delhi Medical Council': 'DMC/R/12345',
  'Gujarat Medical Council': 'G-12345',
  'Haryana Medical Council': 'HN1234',
  'Himachal Pradesh Medical Council': '1234/13',
  'Jharkhand Medical Council': 'JMC/1234',
  'Maharashtra Medical Council': '2016/03/1234',
  'Nagaland Medical Council': 'NMC/R-15/01234',
  'Rajasthan Medical Council': 'RMC-12345',
  'Sikkim Medical Council': 'SMC/1234',
  'Telangana State Medical Council': 'TSMC/FMR/12345',
};

export const regNoPlaceholder = (council: string) =>
  REG_NO_EXAMPLE[council] ?? '12345';
