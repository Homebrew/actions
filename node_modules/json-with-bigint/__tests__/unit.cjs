// ------ Unit tests ------

"use strict";

const { deepStrictEqual } = require("assert");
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
function buildDeepNestedJSON(depth) {
  let value = "leaf";

  for (let i = 0; i < depth; i++) {
    value = { nested: value };
  }

  const jsonString = '{"nested":'.repeat(depth) + '"leaf"' + "}".repeat(depth);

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

  for (const mode of modes) {
    try {
      if (mode === "fallback") delete JSON.rawJSON;
      for (const value of holderValues) {
        deepStrictEqual(
          JSONStringify(value, holderReplacer),
          JSON.stringify(value, holderReplacer),
        );
      }
      console.log(`Replacer holder tests passed (${mode})`);
    } finally {
      if (rawJSONDescriptor) {
        Object.defineProperty(JSON, "rawJSON", rawJSONDescriptor);
      }
    }
  }

  deepStrictEqual(JSONParse(test1JSON), test1Obj);
  console.log("1 test passed");
  deepStrictEqual(JSONStringify(JSONParse(test1JSON)), test1JSON);
  console.log("1 test round-trip passed");

  deepStrictEqual(JSONParse(test2JSON), test2Obj);
  console.log("2 test passed");
  deepStrictEqual(JSONStringify(JSONParse(test2JSON)), test2TersedJSON);
  console.log("2 test round-trip passed");

  deepStrictEqual(JSONParse(test3JSON), test3Obj);
  console.log("3 test passed");
  deepStrictEqual(JSONStringify(JSONParse(test3JSON)), test3JSON);
  console.log("3 test round-trip passed");

  for (const mode of modes) {
    try {
      if (mode === "fallback") {
        delete JSON.rawJSON;
        delete JSON.isRawJSON;
      }
      let result = JSONParse(JSONStringify(deepBigInts));
      for (let i = 0; i < DEEP_NESTING_DEPTH; i++) result = result.nested;
      deepStrictEqual(result, bigIntLeaf);
      console.log(`Deep BigInt round-trip passed (${mode})`);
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
      console.log(`Zero BigInt serialization tests passed (${mode})`);
    } finally {
      if (rawJSONDescriptor) {
        Object.defineProperty(JSON, "rawJSON", rawJSONDescriptor);
      }
    }
  }

  deepStrictEqual(JSONParse(test4JSON), test4Obj);
  console.log("4 test passed");
  deepStrictEqual(JSONStringify(JSONParse(test4JSON)), test4JSON);
  console.log("4 test round-trip passed");

  deepStrictEqual(JSONParse(test5JSON), test5Obj);
  console.log("5 test passed");
  deepStrictEqual(JSONStringify(JSONParse(test5JSON)), test5JSON);
  console.log("5 test round-trip passed");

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
  console.log("Converted-value reviver tests passed");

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
  console.log("Reviver holder tests passed");

  deepStrictEqual(JSONParse(test6JSON), test6Obj);
  console.log("6 test passed");
  deepStrictEqual(JSONStringify(JSONParse(test6JSON)), test6JSON);
  console.log("6 test round-trip passed");

  deepStrictEqual(JSONParse(test7JSON), test7Obj);
  console.log("7 test passed");
  deepStrictEqual(JSONStringify(JSONParse(test7JSON)), test7JSON);
  console.log("7 test round-trip passed");

  deepStrictEqual(JSONStringify(test8Obj, null, 2), test8JSON);
  console.log("8 test passed");
  deepStrictEqual(JSONParse(JSONStringify(test8Obj, null, 2)), test8Obj);
  console.log("8 test round-trip passed");

  for (const { json, value } of nonNumericValues) {
    deepStrictEqual(JSONParse(json), value);
    deepStrictEqual(
      JSONParse(json, (_key, parsed) => parsed),
      value,
    );
  }
  console.log("Non-numeric value coercion tests passed");

  deepStrictEqual(JSONParse(123), 123);
  deepStrictEqual(JSONParse(true), true);
  deepStrictEqual(JSONParse(null), null);
  console.log("Non-string parse input tests passed");

  try {
    JSONParse(JSONStringify(JSONParse(deepNestedJSON.json)));
    console.log("Deep nested test passed");
  } catch (error) {
    console.log("Deep nested test failed:", error);
  }
};

console.log("------ V2 unit tests ------");
runTests();

console.log("\n------ V1 (without context.source) unit tests ------");
JSON.parse = imitateJSONParseWithoutContext;
runTests();
