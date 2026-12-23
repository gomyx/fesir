# fesir: greppable JSON

fesir flattens JSON into one assignment per line, so you can search it with `grep` and see the full path to every value. It can also turn those lines back into JSON.

```console
$ node flatjson.mjs sample.json
```

```text
json = {};
json.service = "billing";
json.replicas = 3;
json.env = [];
json.env[0] = {};
json.env[0].name = "REGION";
json.env[0].value = "eu-west";
json.env[1] = {};
json.env[1].name = "LOG_LEVEL";
json.env[1].value = "debug";
json.labels = {};
json.labels["app.kubernetes.io/name"] = "billing";
json.labels.tier = "backend";
json.paused = false;
```

The answer to "where is that setting?" is now one command away: `node flatjson.mjs sample.json | grep LOG_LEVEL` points straight at `json.env[1]`. It also makes two API responses easy to compare with `diff`, especially with `--sort` (`-s`), which orders object keys alphabetically and leaves array order alone.

## Back to JSON

Feed any subset of the lines to `--unflatten` (`-u`) and you get a document containing just those paths:

```console
$ node flatjson.mjs sample.json | grep value | node flatjson.mjs -u
{
  "env": [
    {
      "value": "eu-west"
    },
    {
      "value": "debug"
    }
  ]
}
```

Parent objects and arrays that `grep` filtered out are recreated from the paths. The `--` separators that `grep -C` inserts are skipped. If you keep only a later array element, the gap before it is filled with `null`, so positions stay correct.

## Format details

Each line is `path = value;`, where the value is a JSON literal, `{}` or `[]`. Keys that are not simple identifiers are written in bracket-and-quote form, as with the `app.kubernetes.io/name` label above, so dots inside keys are never confused with nesting. Strings keep their newlines escaped, which is what guarantees one value per line.

Input comes from a single file argument or standard input. Output can be cut off by `head` without an error.

## Limits

The whole input is parsed at once by `JSON.parse`, so it must fit in memory, and newline-delimited JSON is not accepted. Numbers go through JavaScript doubles: integers beyond 2^53, such as some database IDs, lose precision. Duplicate keys keep the last value. Editing lines by hand before unflattening is fine as long as each stays in the format above; anything else is reported, for example `flatjson: not a flattened line: nope`, with exit status 1.

Requires Node 20+. There are no packages to install.

## Useful searches

Because paths are literal text, ordinary `grep` options do the work of a query language. Use `grep -F 'labels['` for every oddly named label, `grep '= null;'` to find unset values, or `grep -c 'env\[[0-9]*\] = {};'` to count the entries in a list. A top-level array or bare value works too; its lines simply start at `json[0]` or `json`.

Since every line carries its whole path, `sort` can be applied to the output without losing any meaning, and `--unflatten` accepts the lines in any order as long as they do not contradict each other.
