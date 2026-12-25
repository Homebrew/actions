# JSON with BigInt

JS library that allows you to easily serialize and deserialize data with BigInt values

https://www.npmjs.com/package/json-with-bigint

## Why would I need json-with-bigint?

3 reasons:

1. You need to convert some data to/from JSON and it includes BigInt values
2. Native JSON.stringify() and JSON.parse() methods in JS can't work with BigInt
3. Other libraries and pieces of code that you'll find either can't solve this problem while supporting consistent round-trip operations (meaning, you will not get the same BigInt values if you serialize and then deserialize them) or requires you to specify which properties in JSON include BigInt values, or to change your JSON or the way you want to work with your data

## json-with-bigint advantages

✨ Drop-in API: just skip the dot (`JSONParse()`, `JSONStringify()`) — identical signatures, native `BigInt` output, and standard behavior for all other types

🔄 Supports consistent round-trip operations with JSON

```
const data = { bigNumber: 9007199254740992n };
JSONStringify(data) // '{"bigNumber":9007199254740992}'
JSONParse(JSONStringify(data)).bigNumber === 9007199254740992n // true
```

🔍 Automatically detects BigInt values without needing schema hints

🧩 No need to change your JSON or the way you want to work with your data

🎯 Accurately handles floats, negative numbers, and pretty-printed JSON

🏗️ Handles deeply nested structures (5,000+ levels) without call stack overflow

🛡️ Does not pollute global scope (no monkey-patching)

⚡ Supports modern native features (context.source, JSON.rawJSON) with safe automatic fallback for older runtimes

🌐 Isomorphic: runs identically in both browsers and Node.js

📘 Works out of the box with JavaScript and TypeScript (.d.ts included)

📦 Supports both ESM and CommonJS

🪶 Tiny footprint (~2.3 KB minified + gzipped) with zero dependencies (even dev)

🧪 Thoroughly covered by unit and performance tests

🌱 Actively maintained and supported

## Getting Started

This library has no default export. [Why it's a good thing](https://humanwhocodes.com/blog/2019/01/stop-using-default-exports-javascript-module/)

### NPM

Add this library to your project using NPM

```
npm i json-with-bigint
```

and use it

```
import { JSONParse, JSONStringify } from 'json-with-bigint';

const userData = {
  someBigNumber: 9007199254740992n
};

localStorage.setItem('userData', JSONStringify(userData));

const restoredUserData = JSONParse(localStorage.getItem('userData') || '');
```

### CDN

Add this code to your HTML

```
<script src="https://cdn.jsdelivr.net/npm/json-with-bigint/json-with-bigint.min.js"></script>
```

and use it

```
<script>
  const userData = {
    someBigNumber: 9007199254740992n
  };

  localStorage.setItem('userData', JSONStringify(userData));

  const restoredUserData = JSONParse(localStorage.getItem('userData') || '');
</script>
```

### Manually

Download json-with-bigint.min.js from this repository to your project's folder and use it

```
<script src="./json-with-bigint.min.js"></script>
<script>
  const userData = {
    someBigNumber: 9007199254740992n
  };

  localStorage.setItem('userData', JSONStringify(userData));

  const restoredUserData = JSONParse(localStorage.getItem('userData') || '');
</script>
```

## How to use

`JSONParse` - works just like [native JSON.parse](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse), but supports BigInt

`JSONStringify` - works just like [native JSON.stringify](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify), but supports BigInt

Examples:

- `JSONParse('{"someBigNumber":9007199254740992}')`
- `JSONStringify({
someBigNumber: 9007199254740992n
})`
