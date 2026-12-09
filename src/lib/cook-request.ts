// What the Cook screen hands to the recipe page (kept in the browser tab only).
export const COOK_REQUEST_KEY = "use-it-first.cook-request";
export interface CookRequest { ids: string[]; style: string }
