'use strict';

import path = require('path');
import chalk from 'chalk';
import {EVCb} from './index';
import * as fs from 'fs';

const ignoreMissingProp = process.argv.includes('--ignore-missing');
const keyIndex = process.argv.indexOf('-k');
let keyv = '';

if (keyIndex >= 0) {
  keyv = process.argv[keyIndex + 1];
  if (!keyv) {
    throw chalk.magentaBright.bold('read.json: Must pass a keypath to read after -k.');
  }
}

const evalIndex = process.argv.indexOf('--eval');
let evalExpression = '';

if (evalIndex >= 0) {
  evalExpression = process.argv[evalIndex + 1];
  if (!evalExpression) {
    throw chalk.magenta('You passed --eval, but no subsequent argument was passed.');
  }
}

if (keyv && evalExpression) {
  throw chalk.magenta('read.json: -k and --eval are mutually exclusive.');
}

const getFileData = (cb: EVCb<string>) => {

  const index = process.argv.indexOf('-f');

  if (index >= 0) {

    let jsonFile = process.argv[index + 1];
    if (!jsonFile) {
      return process.nextTick(cb, new Error('read.json: Must pass a file path after -f.'));
    }

    if (!path.isAbsolute(jsonFile)) {
      jsonFile = path.resolve(process.cwd(), jsonFile);
    }

    return fs.readFile(jsonFile, (err, data) => {

      if (err) {
        return cb(new Error(`read.json: Could not load json file at path: ${jsonFile}: ${err.message}`));
      }

      cb(null, String(data).trim());
    });
  }

  let stdin = '';
  process.stdin.setEncoding('utf8');
  process.stdin.resume().on('data', d => {
    stdin += String(d);
  })
    .once('end', () => {
      cb(null, stdin);
    });

};

interface ReadResult {
  found: boolean;
  value?: any;
}

const readKeyPath = (root: any, keyPath: string): ReadResult => {
  if (!keyPath) {
    return {found: true, value: root};
  }

  let value = root;
  for (const key of keyPath.split('.').filter(Boolean)) {
    if (value === null || typeof value === 'undefined') {
      return {found: false};
    }

    const container = Object(value);
    if (!Object.prototype.hasOwnProperty.call(container, key)) {
      return {found: false};
    }
    value = container[key];
  }

  return {found: true, value};
};

const render = (value: any): string => {
  if (typeof value === 'undefined') {
    return '';
  }
  if (value !== null && typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
};

getFileData((err, data) => {

  if (err) {
    console.error(chalk.magenta(err.message));
    process.exitCode = 1;
    return;
  }

  let root: any;
  try {
    root = JSON.parse(data);
  }
  catch (parseErr) {
    console.error(chalk.magenta(`read.json: Invalid JSON: ${parseErr.message}`));
    process.exitCode = 1;
    return;
  }

  let result: ReadResult;
  if (evalExpression) {
    try {
      const evaluate = new Function('obj', `"use strict"; return (obj${evalExpression});`);
      const value = evaluate(root);
      result = {found: typeof value !== 'undefined', value};
    }
    catch (evalErr) {
      console.error(chalk.magenta(`read.json: Could not evaluate expression: ${evalErr.message}`));
      process.exitCode = 1;
      return;
    }
  }
  else {
    result = readKeyPath(root, keyv);
  }

  if (!result.found) {
    if (ignoreMissingProp) {
      console.log('');
      return;
    }
    console.error(chalk.magenta(`read.json: Key path was not found: ${keyv || evalExpression}`));
    process.exitCode = 2;
    return;
  }

  console.log(render(result.value));
});
