// ISO 3166-1 alpha-2 codes with international dialling prefixes.
const DATA: [string, string][] = [
  ["AD", "376"], ["AE", "971"], ["AF", "93"], ["AG", "1"], ["AL", "355"], ["AM", "374"], ["AO", "244"], ["AR", "54"],
  ["AT", "43"], ["AU", "61"], ["AZ", "994"], ["BA", "387"], ["BB", "1"], ["BD", "880"], ["BE", "32"], ["BG", "359"],
  ["BH", "973"], ["BN", "673"], ["BO", "591"], ["BR", "55"], ["BS", "1"], ["BT", "975"], ["BW", "267"], ["BY", "375"],
  ["BZ", "501"], ["CA", "1"], ["CH", "41"], ["CI", "225"], ["CL", "56"], ["CM", "237"], ["CN", "86"], ["CO", "57"],
  ["CR", "506"], ["CY", "357"], ["CZ", "420"], ["DE", "49"], ["DK", "45"], ["DO", "1"], ["DZ", "213"], ["EC", "593"],
  ["EE", "372"], ["EG", "20"], ["ES", "34"], ["ET", "251"], ["FI", "358"], ["FJ", "679"], ["FR", "33"], ["GB", "44"],
  ["GE", "995"], ["GH", "233"], ["GR", "30"], ["GT", "502"], ["HK", "852"], ["HN", "504"], ["HR", "385"], ["HU", "36"],
  ["ID", "62"], ["IE", "353"], ["IL", "972"], ["IN", "91"], ["IQ", "964"], ["IS", "354"], ["IT", "39"], ["JM", "1"],
  ["JO", "962"], ["JP", "81"], ["KE", "254"], ["KH", "855"], ["KR", "82"], ["KW", "965"], ["KZ", "7"], ["LB", "961"],
  ["LI", "423"], ["LK", "94"], ["LT", "370"], ["LU", "352"], ["LV", "371"], ["MA", "212"], ["MC", "377"], ["MD", "373"],
  ["ME", "382"], ["MK", "389"], ["MT", "356"], ["MU", "230"], ["MV", "960"], ["MX", "52"], ["MY", "60"], ["NA", "264"],
  ["NG", "234"], ["NL", "31"], ["NO", "47"], ["NP", "977"], ["NZ", "64"], ["OM", "968"], ["PA", "507"], ["PE", "51"],
  ["PH", "63"], ["PK", "92"], ["PL", "48"], ["PR", "1"], ["PT", "351"], ["PY", "595"], ["QA", "974"], ["RO", "40"],
  ["RS", "381"], ["RW", "250"], ["SA", "966"], ["SC", "248"], ["SE", "46"], ["SG", "65"], ["SI", "386"], ["SK", "421"],
  ["SN", "221"], ["SV", "503"], ["TH", "66"], ["TN", "216"], ["TR", "90"], ["TT", "1"], ["TW", "886"], ["TZ", "255"],
  ["UA", "380"], ["UG", "256"], ["US", "1"], ["UY", "598"], ["UZ", "998"], ["VN", "84"], ["ZA", "27"], ["ZM", "260"],
  ["ZW", "263"],
];

const names = new Intl.DisplayNames(["en"], { type: "region" });

export type Country = { code: string; name: string; dialCode: string };

export const COUNTRIES: Country[] = DATA.map(([code, dial]) => ({
  code,
  name: names.of(code) ?? code,
  dialCode: `+${dial}`,
})).sort((a, b) => a.name.localeCompare(b.name));

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

export function countryName(code: string | null | undefined): string {
  if (!code) return "";
  return BY_CODE.get(code.toUpperCase())?.name ?? code;
}

export function isValidCountry(code: string): boolean {
  return BY_CODE.has(code.toUpperCase());
}

export function dialCode(code: string): string {
  return BY_CODE.get(code.toUpperCase())?.dialCode ?? "";
}

/** Countries whose addresses don't use postal codes. */
export const NO_POSTAL_CODE = new Set(["AE", "AG", "BS", "BZ", "FJ", "GH", "HK", "JM", "QA", "SC", "TT", "UG", "ZW"]);
