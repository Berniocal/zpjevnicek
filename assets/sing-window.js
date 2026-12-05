export const SING_LOOKAHEAD=3;
export const MAX_SING_LOOKAHEAD=18;
export function lookaheadForStall(secondsWithoutAdvance){
 if(secondsWithoutAdvance>=26)return MAX_SING_LOOKAHEAD;
 if(secondsWithoutAdvance>=17)return 12;
 if(secondsWithoutAdvance>=10)return 8;
 return secondsWithoutAdvance>=5?5:SING_LOOKAHEAD;
}
export function normalizeLookahead(value){
 return Math.max(SING_LOOKAHEAD,Math.min(MAX_SING_LOOKAHEAD,Math.round(Number(value)||SING_LOOKAHEAD)));
}
