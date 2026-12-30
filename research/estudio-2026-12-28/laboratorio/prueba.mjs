// The only fixture is JSON, never user-supplied executable code.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
export const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
export const file=name=>path.join('.git','test-lab-'+name+'.json');
export function read(name) {return JSON.parse(fs.readFileSync(file(name),'utf8'))}
export function save(name,value) {
  fs.writeFileSync(file(name)+'.new',JSON.stringify(value));
  fs.renameSync(file(name)+'.new',file(name));
}
export function current() {
  return {tree:git('write-tree'),suite:read('suite')};
}
export function check(candidate) {
  const invoice=JSON.parse(git('show',candidate.tree+':compra.json'));
  const valid=invoice.total===invoice.price*invoice.units;
  switch(candidate.suite) {
    case 'arithmetic': return valid;
    case 'cap25': return valid && invoice.total<=25;
    default: throw Error('unexpected suite');
  }
}
