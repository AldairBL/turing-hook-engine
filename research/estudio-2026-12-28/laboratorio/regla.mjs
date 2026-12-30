// A tiny transition system. The executor supplies candidate and outcome.
// This module neither runs arbitrary commands nor grants authority outside the lab.
export const init = () => ({last:false, clean:false, receipt:null});
export function finish(state, candidate, ok) {
  return {...state, last: ok === true, clean: ok === true,
    receipt: ok === true ? {...candidate} : null};
}
export function edit(state) {return {...state,clean:false}}
export function decision(mode,state,current) {
  switch(mode) {
    case "free": return true;
    case "never": return false;
    case "last": return state.last === true;
    case "flag": return state.clean === true;
    case "receipt": {
      const r=state.receipt;
      return !!r && !!current && typeof current.tree==='string' && current.tree.length>0
        && typeof current.suite==='string' && current.suite.length>0
        && r.tree === current.tree && r.suite === current.suite;
    }
    default: throw new Error("unknown lab policy");
  }
}
