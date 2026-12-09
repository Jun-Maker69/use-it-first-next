// What the Cook screen hands to the recipe page (kept in the browser tab only).
// Every tap on "Get recipes" makes a new request with a new id, so the recipe page always asks the AI again
// with the latest ticks and diet (the recipe page can be kept alive by the app, so it must not reuse old results).
export const COOK_REQUEST_KEY = "use-it-first.cook-request";
export interface CookRequest { id: string; ids: string[]; style: string }
