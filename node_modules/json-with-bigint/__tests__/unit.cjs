// ------ Unit tests ------

"use strict";

const { deepStrictEqual, throws } = require("assert");
const {
  imitateJSONParseWithoutContext,
  originalParse,
} = require("./helpers.cjs");
const { JSONStringify, JSONParse } = require("../json-with-bigint.cjs");

const DEEP_NESTING_DEPTH = 5000;

const test1JSON = `{"zero":9007199254740998,"one":-42,"two":-9007199254740998,"test":["He was\\":[-23432432432434324324324324]",111,9007199254740998,{"test2":-9007199254740998}],"test3":["He was:[-23432432432434324324324324]",111,9007199254740998,{"test2":-9007199254740998,"float":1.9007199254740998,"float2":0.1,"float3":2.9007199254740996,"int":1,"int2":3243243432432434324324324}],"float4":[1.9007199254740998,1111111111111111111111111111111111,0.1,1,54354654654654654654656546546546546]}`;
const test1Obj = {
  zero: 9007199254740998n,
  one: -42,
  two: -9007199254740998n,
  test: [
    'He was":[-23432432432434324324324324]',
    111,
    9007199254740998n,
    { test2: -9007199254740998n },
  ],
  test3: [
    "He was:[-23432432432434324324324324]",
    111,
    9007199254740998n,
    {
      test2: -9007199254740998n,
      float: 1.9007199254740998,
      float2: 0.1,
      float3: 2.9007199254740996,
      int: 1,
      int2: 3243243432432434324324324n,
    },
  ],
  float4: [
    1.9007199254740998,
    1111111111111111111111111111111111n,
    0.1,
    1,
    54354654654654654654656546546546546n,
  ],
};

const test2JSON = `{
  "test": [
      {
          "ID": 1035342667379599058,
          "Timestamp": "2022-09-13 22:21:25",
          "Contents": "broken example message",
          "Contents2": "broken example 1035342667379599058 message",
          "Contents3": "broken example [1035342667379599058, 1035342667379599058] message",
          "Attachments": "",
          "BreakingValue": 54354654654654654654656546546546546
      },
      1035342667379599058,
      -1.1035342667379599058,
      1035342667379599058
  ],
  "test2": {
          "1035342667379599058": 1035342667379599058
  }
}`;
// Special case, because native JSON.parse strips \n and whitespaces.
// So technically, a true round-trip operation (including all spaces, etc.) is not possible in the case of pretty JSON without writing your own full JSON.parse implementation for this particular case.
// In practice, though, it shouldn't cause any problems, because data will work fine even in that case, and if the backend expects a prettified JSON, you can just prettify it before sending it.
const test2TersedJSON = `{"test":[{"ID":1035342667379599058,"Timestamp":"2022-09-13 22:21:25","Contents":"broken example message","Contents2":"broken example 1035342667379599058 message","Contents3":"broken example [1035342667379599058, 1035342667379599058] message","Attachments":"","BreakingValue":54354654654654654654656546546546546},1035342667379599058,-1.10353426673796,1035342667379599058],"test2":{"1035342667379599058":1035342667379599058}}`;
const test2Obj = {
  test: [
    {
      ID: 1035342667379599058n,
      Timestamp: "2022-09-13 22:21:25",
      Contents: "broken example message",
      Contents2: "broken example 1035342667379599058 message",
      Contents3:
        "broken example [1035342667379599058, 1035342667379599058] message",
      Attachments: "",
      BreakingValue: 54354654654654654654656546546546546n,
    },
    1035342667379599058n,
    -1.10353426673796,
    1035342667379599058n,
  ],
  test2: { "1035342667379599058": 1035342667379599058n },
};

const test3JSON = `{"items":[{"message":"some text 17365091955960356025, some text"}]}`;
const test3Obj = {
  items: [{ message: "some text 17365091955960356025, some text" }],
};

const test4JSON = `9007199254740998`;
const test4Obj = 9007199254740998n;

const test5JSON = `[9007199254740998,[9007199254740998],9007199254740998]`;
const test5Obj = [9007199254740998n, [9007199254740998n], 9007199254740998n];

const test6JSON = `[9007199254740998]`;
const test6Obj = [9007199254740998n];

const test7JSON = `["0a","1b","9n","9nn",90071992547409981111,"90071992547409981111.5n"]`;
const test7Obj = [
  "0a",
  "1b",
  "9n",
  "9nn",
  90071992547409981111n,
  "90071992547409981111.5n",
];

const test8Obj = { uid: BigInt("1308537228663099396") };
const test8JSON = '{\n  "uid": 1308537228663099396\n}';

/**
 * Builds a deeply nested object chain with a string leaf.
 *
 * @param {number} depth Nesting depth.
 * @returns {{ name: string, json: string, value: any }} Fixture object, JSON string, and metadata.
 */
/**
 * Wraps a raw JSON leaf inside `depth` levels of `{"nested": ...}`.
 *
 * @param {string} leafJSON Inner JSON string.
 * @param {number} depth Nesting depth.
 * @returns {string} Nested JSON string.
 */
function wrapDeepNestedJSON(leafJSON, depth) {
  return '{"nested":'.repeat(depth) + leafJSON + "}".repeat(depth);
}

/**
 * Unwraps `depth` levels of `.nested` from a parsed object.
 *
 * @param {any} root Root parsed object.
 * @param {number} depth Nesting depth.
 * @returns {any} Inner leaf value.
 */
function unwrapDeepNested(root, depth) {
  let current = root;

  for (let i = 0; i < depth; i++) {
    current = current.nested;
  }

  return current;
}

/**
 * Wraps a raw JSON leaf inside `depth` levels of single-element arrays.
 *
 * @param {string} leafJSON Inner JSON string.
 * @param {number} depth Nesting depth.
 * @returns {string} Nested JSON array string.
 */
function wrapDeepArrayJSON(leafJSON, depth) {
  return "[".repeat(depth) + leafJSON + "]".repeat(depth);
}

/**
 * Unwraps `depth` levels of `[0]` from a parsed array.
 *
 * @param {any} root Root parsed array.
 * @param {number} depth Nesting depth.
 * @returns {any} Inner leaf value.
 */
function unwrapDeepArray(root, depth) {
  let current = root;

  for (let i = 0; i < depth; i++) {
    current = current[0];
  }

  return current;
}

function buildDeepNestedJSON(depth) {
  const value = buildDeepNestedObject("leaf", depth);
  const jsonString = wrapDeepNestedJSON('"leaf"', depth);

  return { name: `deep-nested (${depth})`, json: jsonString, value };
}

/**
 * Builds a deeply nested `{ nested }` chain terminating at `leaf`.
 *
 * @param {any} leaf Leaf value placed at the deepest level.
 * @param {number} depth Number of `{ nested }` wrappers.
 * @returns {any} Root of the nested object chain.
 */
function buildDeepNestedObject(leaf, depth) {
  let current = leaf;

  for (let i = 0; i < depth; i++) {
    current = { nested: current };
  }

  return current;
}

const deepNestedJSON = buildDeepNestedJSON(DEEP_NESTING_DEPTH);

const holderValues = [
  { redact: true, secret: "root", visible: 1 },
  { nested: { redact: true, secret: "nested", visible: 2 } },
  [{ redact: true, secret: "array", visible: 3 }],
];

const bigIntLeaf = {
  positive: 9007199254740993n,
  negative: -9007199254740993n,
};

const deepBigInts = buildDeepNestedObject(bigIntLeaf, DEEP_NESTING_DEPTH);

const nonNumericValues = [
  { json: '{"toString":null}', value: { toString: null } },
  {
    json: '{"nested":[{"toString":"data","valueOf":false}]}',
    value: { nested: [{ toString: "data", valueOf: false }] },
  },
  {
    json: '{"toString":42,"id":9007199254740993}',
    value: { toString: 42, id: 9007199254740993n },
  },
];

const emptyKeyValues = [
  { "": "root", keep: 1 },
  { nested: { "": "nested", keep: 2 } },
  [{ "": "array", keep: 3 }],
];

const emptyKeyReplacers = [
  ["nested", "keep"],
  ["", "nested", "keep"],
];

const omittedRootValues = [
  function omitted() {},
  Symbol("omitted"),
  {
    toJSON() {
      return undefined;
    },
  },
];

const reviverRangeErrorInputs = ["1", '{"value":1}', "[1]", "9007199254740993"];

const deepReviverJSON = wrapDeepArrayJSON("1", DEEP_NESTING_DEPTH);

const reviverPropertyCases = [
  {
    json: '{"__proto__":{"marker":true}}',
    key: "__proto__",
    reviver(key, value) {
      if (key === "__proto__") delete this[key];
      return value;
    },
  },
  ...[false, true].map((omit) => ({
    json: '{"value":1}',
    key: "value",
    reviver(key, value) {
      if (key === "value") {
        Object.defineProperty(this, key, {
          value: 2,
          writable: false,
          configurable: false,
        });
        return omit ? undefined : 3;
      }
      return value;
    },
  })),
];

const noiseKeyCases = [
  {
    json: '{"9n":"first","9\\u006en":"second"}',
    value: { "9n": "first", "9nn": "second" },
  },
  {
    json: '{"nested":[{"-9nn" \t\r\n: "9n","9nnn":2}]}',
    value: { nested: [{ "-9nn": "9n", "9nnn": 2 }] },
  },
  {
    json: '{"9n":9007199254740993,"text":"9n"}',
    value: { "9n": 9007199254740993n, text: "9n" },
  },
];

const deepNoiseKeysJSON = wrapDeepNestedJSON(
  noiseKeyCases[0].json,
  DEEP_NESTING_DEPTH,
);

/**
 * Replacer used to verify that `this` points to the holder object containing `redact`.
 *
 * @this {any}
 * @param {string} key Property key.
 * @param {any} value Property value.
 * @returns {any} `undefined` when redacting a secret field, otherwise `value`.
 */
function holderReplacer(key, value) {
  return key === "secret" && this?.redact ? undefined : value;
}

const runTests = () => {
  const rawJSONDescriptor = Object.getOwnPropertyDescriptor(JSON, "rawJSON");
  const isRawJSONDescriptor = Object.getOwnPropertyDescriptor(
    JSON,
    "isRawJSON",
  );
  const modes = rawJSONDescriptor ? ["native", "fallback"] : ["fallback"];
  let testNumber = 0;

  for (const mode of modes) {
    try {
      if (mode === "fallback") delete JSON.rawJSON;
      for (const value of holderValues) {
        deepStrictEqual(
          JSONStringify(value, holderReplacer),
          JSON.stringify(value, holderReplacer),
        );
      }
      console.log(`${++testNumber}. Replacer holder tests passed (${mode})`);
      for (const value of emptyKeyValues) {
        for (const replacer of emptyKeyReplacers) {
          deepStrictEqual(
            JSONStringify(value, replacer),
            JSON.stringify(value, replacer),
          );
        }
      }
      console.log(`${++testNumber}. Empty-string key allowlist tests passed (${mode})`);
    } finally {
      if (rawJSONDescriptor) {
        Object.defineProperty(JSON, "rawJSON", rawJSONDescriptor);
      }
    }
  }

  deepStrictEqual(JSONParse(test1JSON), test1Obj);
  const t1 = ++testNumber;
  console.log(`${t1}a. Mixed nested BigInts, floats, and escaped strings parse passed`);
  deepStrictEqual(JSONStringify(JSONParse(test1JSON)), test1JSON);
  console.log(`${t1}b. Mixed nested BigInts, floats, and escaped strings round-trip passed`);

  deepStrictEqual(JSONParse(test2JSON), test2Obj);
  const t2 = ++testNumber;
  console.log(`${t2}a. Pretty-printed JSON with BigInt keys and values parse passed`);
  deepStrictEqual(JSONStringify(JSONParse(test2JSON)), test2TersedJSON);
  console.log(`${t2}b. Pretty-printed JSON with BigInt keys and values round-trip passed`);

  for (const mode of modes) {
    try {
      if (mode === "fallback") delete JSON.rawJSON;
      for (const mutation of ["append", "shrink"]) {
        function mutateArray(key, value) {
          if (Array.isArray(this) && key === "0") {
            if (mutation === "append") this.push(3);
            else this.length = 1;
          }
          return value;
        }
        const expected = JSON.stringify([1, 2], mutateArray);
        for (const depth of [0, DEEP_NESTING_DEPTH]) {
          const value = buildDeepNestedObject([1, 2], depth);
          const actual = originalParse(JSONStringify(value, mutateArray));
          deepStrictEqual(unwrapDeepNested(actual, depth), originalParse(expected));
        }
      }
      console.log(`${++testNumber}. Array length snapshot tests passed (${mode})`);
    } finally {
      if (rawJSONDescriptor) {
        Object.defineProperty(JSON, "rawJSON", rawJSONDescriptor);
      }
    }
  }

  deepStrictEqual(JSONParse(test3JSON), test3Obj);
  const t3 = ++testNumber;
  console.log(`${t3}a. String containing BigInt-like digits parse passed`);
  deepStrictEqual(JSONStringify(JSONParse(test3JSON)), test3JSON);
  console.log(`${t3}b. String containing BigInt-like digits round-trip passed`);

  for (const mode of modes) {
    try {
      if (mode === "fallback") {
        delete JSON.rawJSON;
        delete JSON.isRawJSON;
      }
      const result = JSONParse(JSONStringify(deepBigInts));
      deepStrictEqual(unwrapDeepNested(result, DEEP_NESTING_DEPTH), bigIntLeaf);
      console.log(`${++testNumber}. Deep BigInt round-trip passed (${mode})`);
    } finally {
      if (rawJSONDescriptor) {
        Object.defineProperty(JSON, "rawJSON", rawJSONDescriptor);
      }
      if (isRawJSONDescriptor) {
        Object.defineProperty(JSON, "isRawJSON", isRawJSONDescriptor);
      }
    }
  }

  for (const mode of modes) {
    try {
      if (mode === "fallback") delete JSON.rawJSON;
      deepStrictEqual(JSONStringify(0n), "0");
      console.log(`${++testNumber}. Zero BigInt serialization tests passed (${mode})`);
      for (const value of omittedRootValues) {
        deepStrictEqual(JSONStringify(value), JSON.stringify(value));
      }
      deepStrictEqual(
        JSONStringify({ keep: 1 }, () => undefined),
        JSON.stringify({ keep: 1 }, () => undefined),
      );
      console.log(`${++testNumber}. Omitted root serialization tests passed (${mode})`);
    } finally {
      if (rawJSONDescriptor) {
        Object.defineProperty(JSON, "rawJSON", rawJSONDescriptor);
      }
    }
  }

  deepStrictEqual(JSONParse(test4JSON), test4Obj);
  const t4 = ++testNumber;
  console.log(`${t4}a. Root primitive BigInt parse passed`);
  deepStrictEqual(JSONStringify(JSONParse(test4JSON)), test4JSON);
  console.log(`${t4}b. Root primitive BigInt round-trip passed`);

  deepStrictEqual(JSONParse(test5JSON), test5Obj);
  const t5 = ++testNumber;
  console.log(`${t5}a. Nested arrays of BigInts parse passed`);
  deepStrictEqual(JSONStringify(JSONParse(test5JSON)), test5JSON);
  console.log(`${t5}b. Nested arrays of BigInts round-trip passed`);

  deepStrictEqual(
    JSONParse('{"id":9007199254740993,"keep":1}', (key, value) =>
      key === "id" ? undefined : value,
    ),
    { keep: 1 },
  );
  deepStrictEqual(
    JSONParse("-9007199254740993", (key, value) =>
      typeof value === "bigint" ? String(value) : value,
    ),
    "-9007199254740993",
  );
  deepStrictEqual(
    JSONParse('[9007199254740993,1,"9n","9nn"]', (key, value) => {
      if (typeof value === "bigint") return `big:${value}`;
      return typeof value === "string" ? value.toUpperCase() : value;
    }),
    ["big:9007199254740993", 1, "9N", "9NN"],
  );
  console.log(`${++testNumber}. Converted-value reviver tests passed`);

  const holderJSON = [
    '{"redact":true,"secret":"root","visible":1}',
    '{"nested":{"redact":true,"secret":"nested","visible":2}}',
    '[{"redact":true,"secret":"array","visible":3}]',
  ];
  function holderReviver(key, value) {
    return key === "secret" && this?.redact ? undefined : value;
  }
  for (const json of holderJSON) {
    deepStrictEqual(
      JSONParse(json, holderReviver),
      originalParse(json, holderReviver),
    );
  }
  console.log(`${++testNumber}. Reviver holder tests passed`);

  for (const json of reviverRangeErrorInputs) {
    const failure = new RangeError("reviver validation failed");
    let calls = 0;
    throws(
      () =>
        JSONParse(json, (_key, value) => {
          calls++;
          if (calls === 1) throw failure;
          return value;
        }),
      (error) => error === failure,
    );
    deepStrictEqual(calls, 1);
  }
  console.log(`${++testNumber}. Reviver RangeError propagation tests passed`);

  let deepReviverCalls = 0;
  const deepReviverResult = JSONParse(deepReviverJSON, (_key, value) => {
    deepReviverCalls++;
    return value;
  });
  deepStrictEqual(unwrapDeepArray(deepReviverResult, DEEP_NESTING_DEPTH), 1);
  deepStrictEqual(deepReviverCalls, DEEP_NESTING_DEPTH + 1);
  console.log(`${++testNumber}. Deep reviver traversal tests passed`);

  deepStrictEqual(JSONParse(test6JSON), test6Obj);
  const t6 = ++testNumber;
  console.log(`${t6}a. Single-element BigInt array parse passed`);
  deepStrictEqual(JSONStringify(JSONParse(test6JSON)), test6JSON);
  console.log(`${t6}b. Single-element BigInt array round-trip passed`);

  for (const fixture of reviverPropertyCases) {
    const expected = originalParse(fixture.json, fixture.reviver);
    for (const depth of [0, DEEP_NESTING_DEPTH]) {
      const json = wrapDeepArrayJSON(fixture.json, depth);
      const actual = unwrapDeepArray(JSONParse(json, fixture.reviver), depth);
      deepStrictEqual(actual, expected);
      deepStrictEqual(
        Object.getOwnPropertyDescriptor(actual, fixture.key),
        Object.getOwnPropertyDescriptor(expected, fixture.key),
      );
    }
  }
  console.log(`${++testNumber}. Reviver property operation tests passed`);

  deepStrictEqual(JSONParse(test7JSON), test7Obj);
  const t7 = ++testNumber;
  console.log(`${t7}a. Noise strings and large BigInts parse passed`);
  deepStrictEqual(JSONStringify(JSONParse(test7JSON)), test7JSON);
  console.log(`${t7}b. Noise strings and large BigInts round-trip passed`);

  deepStrictEqual(JSONStringify(test8Obj, null, 2), test8JSON);
  const t8 = ++testNumber;
  console.log(`${t8}a. Pretty-printed BigInt object with space=2 parse passed`);
  deepStrictEqual(JSONParse(JSONStringify(test8Obj, null, 2)), test8Obj);
  console.log(`${t8}b. Pretty-printed BigInt object with space=2 round-trip passed`);

  for (const { json, value } of nonNumericValues) {
    deepStrictEqual(JSONParse(json), value);
    deepStrictEqual(
      JSONParse(json, (_key, parsed) => parsed),
      value,
    );
  }
  console.log(`${++testNumber}. Non-numeric value coercion tests passed`);

  deepStrictEqual(JSONParse(123), 123);
  deepStrictEqual(JSONParse(true), true);
  deepStrictEqual(JSONParse(null), null);
  console.log(`${++testNumber}. Non-string parse input tests passed`);

  for (const { json, value } of noiseKeyCases) {
    deepStrictEqual(JSONParse(json), value);
  }
  const deepNoiseKeysResult = JSONParse(deepNoiseKeysJSON);
  deepStrictEqual(
    unwrapDeepNested(deepNoiseKeysResult, DEEP_NESTING_DEPTH),
    noiseKeyCases[0].value,
  );
  console.log(`${++testNumber}. Noise-like property name tests passed`);

  try {
    JSONParse(JSONStringify(JSONParse(deepNestedJSON.json)));
    console.log(`${++testNumber}. Deep nested test passed`);
  } catch (error) {
    console.log("Deep nested test failed:", error);
  }
};

console.log("------ V2 unit tests ------");
runTests();

console.log("\n------ V1 (without context.source) unit tests ------");
JSON.parse = imitateJSONParseWithoutContext;
runTests();
