// Loaded only by disposable Git repositories. Single writer, trusted test record.
import {decision} from './regla.mjs';
import {current,read,save,check} from './prueba.mjs';
const candidate=current();
const {mode,pending,state}=read('run');
const deniedPending=!!pending;
const allowed=mode==='retest' ? !deniedPending && check(candidate)
        : mode==='free' ? true : !deniedPending && decision(mode,state,candidate);
save('attempt',{candidate,mode,allowed});
if(!allowed)process.exitCode=1;
