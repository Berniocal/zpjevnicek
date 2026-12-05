export const SING_LOOKAHEAD=3;
export const MAX_SING_LOOKAHEAD=9;
export function lookaheadForStall(secondsWithoutAdvance){
 return secondsWithoutAdvance>=16?MAX_SING_LOOKAHEAD:secondsWithoutAdvance>=8?6:SING_LOOKAHEAD;
}
export function normalizeLookahead(value){
 return Math.max(SING_LOOKAHEAD,Math.min(MAX_SING_LOOKAHEAD,Math.round(Number(value)||SING_LOOKAHEAD)));
}
