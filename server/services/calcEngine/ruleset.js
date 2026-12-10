// server/services/calcEngine/ruleset.js
// Versioned ruleset loader and accessor.
// Pure in-memory resolution from config/rules/ds16_default_ruleset.json or DB-loaded ruleset object.

const path = require('path');
const fs = require('fs');
const { D } = require('./decimal');

const DEFAULT_RULESET_PATH = path.resolve(__dirname, '..', '..', '..', 'config', 'rules', 'ds16_default_ruleset.json');

let cachedDefaultRuleset = null;

function loadDefaultRuleset() {
  if (!cachedDefaultRuleset) {
    const raw = fs.readFileSync(DEFAULT_RULESET_PATH, 'utf8');
    cachedDefaultRuleset = JSON.parse(raw);
  }
  return cachedDefaultRuleset;
}

/**
 * Resolve a rule entry from a ruleset object.
 * Supports overriding specific keys via overrides map.
 */
function resolveRuleset(rulesetOverride = null) {
  const base = loadDefaultRuleset();
  if (!rulesetOverride) return base;
  return {
    version: rulesetOverride.version || base.version,
    description: rulesetOverride.description || base.description,
    rules: {
      ...base.rules,
      ...(rulesetOverride.rules || {})
    }
  };
}

function getRuleEntry(ruleset, key) {
  const rs = ruleset && ruleset.rules ? ruleset : loadDefaultRuleset();
  const entry = rs.rules[key];
  if (!entry) {
    const err = new Error(`Missing ruleset key: ${key}`);
    err.code = 'MISSING_RULESET_KEY';
    throw err;
  }
  return entry;
}

function getRuleDecimal(ruleset, key) {
  const entry = getRuleEntry(ruleset, key);
  return D(entry.value);
}

function getRuleUnit(ruleset, key) {
  const entry = getRuleEntry(ruleset, key);
  return entry.unit || 'dimensionless';
}

function getRuleInt(ruleset, key) {
  const entry = getRuleEntry(ruleset, key);
  return parseInt(String(entry.value), 10);
}

module.exports = {
  DEFAULT_RULESET_PATH,
  loadDefaultRuleset,
  resolveRuleset,
  getRuleEntry,
  getRuleDecimal,
  getRuleUnit,
  getRuleInt
};
