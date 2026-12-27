import { runQA } from './qa.mjs';
const report=runQA(Number(process.argv[2])||100000);
console.log(JSON.stringify(report,null,2));if(report.failed)process.exitCode=1;
