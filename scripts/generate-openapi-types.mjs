#!/usr/bin/env node
/**
 * Zero-dependency OpenAPI 3.1 -> TypeScript contract generator for PetCare OS.
 *
 * Usage:
 *   node scripts/generate-openapi-types.mjs          # Generates packages/types/src/generated-openapi.ts
 *   node scripts/generate-openapi-types.mjs --check  # Fails with exit code 1 if generated file drifted
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OPENAPI_PATH = path.join(ROOT_DIR, 'docs', 'api', 'OPENAPI.yaml');
const OUTPUT_PATH = path.join(ROOT_DIR, 'packages', 'types', 'src', 'generated-openapi.ts');

const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options']);

function unquoteYamlScalar(raw) {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function escapeTsString(value) {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ');
}

function parseOpenApiSpec(content) {
  const lines = content.split(/\r?\n/);

  let openapiVersion = '3.1.0';
  let title = 'PetCare OS REST API';
  let apiVersion = '1.0.0';

  let topSection = null;
  let componentSubSection = null;

  /** @type {Map<string, { type: string | null; enumValues: string[]; required: Set<string>; properties: Map<string, { type: string | null; ref: string | null; nullable: boolean }> }>} */
  const schemas = new Map();
  let currentSchemaName = null;
  let currentSchemaSub = null;
  let currentPropName = null;

  /** @type {Map<string, Map<string, { operationId: string | null; summary: string | null; tags: string[]; scope: string | null; permission: string | null; entitlement: string | null }>>} */
  const paths = new Map();
  let currentPath = null;
  let currentMethod = null;
  let currentOpSub = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const indent = rawLine.length - rawLine.trimStart().length;

    if (indent === 0) {
      currentSchemaName = null;
      currentSchemaSub = null;
      currentPropName = null;
      currentPath = null;
      currentMethod = null;
      currentOpSub = null;
      componentSubSection = null;

      if (trimmed.startsWith('openapi:')) {
        openapiVersion = unquoteYamlScalar(trimmed.slice('openapi:'.length));
        topSection = null;
      } else if (trimmed === 'info:') {
        topSection = 'info';
      } else if (trimmed === 'components:') {
        topSection = 'components';
      } else if (trimmed === 'paths:') {
        topSection = 'paths';
      } else {
        topSection = null;
      }
      continue;
    }

    if (topSection === 'info' && indent === 2) {
      if (trimmed.startsWith('title:')) {
        title = unquoteYamlScalar(trimmed.slice('title:'.length));
      } else if (trimmed.startsWith('version:')) {
        apiVersion = unquoteYamlScalar(trimmed.slice('version:'.length));
      }
      continue;
    }

    if (topSection === 'components') {
      if (indent === 2) {
        componentSubSection = trimmed.endsWith(':') ? trimmed.slice(0, -1) : null;
        currentSchemaName = null;
        currentSchemaSub = null;
        currentPropName = null;
        continue;
      }

      if (componentSubSection === 'schemas') {
        if (indent === 4 && trimmed.endsWith(':')) {
          currentSchemaName = unquoteYamlScalar(trimmed.slice(0, -1));
          currentSchemaSub = null;
          currentPropName = null;
          if (!schemas.has(currentSchemaName)) {
            schemas.set(currentSchemaName, {
              type: null,
              enumValues: [],
              required: new Set(),
              properties: new Map(),
            });
          }
          continue;
        }

        if (!currentSchemaName) continue;
        const schema = schemas.get(currentSchemaName);

        if (indent === 6) {
          currentPropName = null;
          if (trimmed.startsWith('type:')) {
            const val = trimmed.slice('type:'.length).trim();
            schema.type = val ? unquoteYamlScalar(val) : null;
            currentSchemaSub = val ? null : 'type';
          } else if (trimmed === 'enum:') {
            currentSchemaSub = 'enum';
          } else if (trimmed === 'required:') {
            currentSchemaSub = 'required';
          } else if (trimmed === 'properties:') {
            currentSchemaSub = 'properties';
          } else {
            currentSchemaSub = null;
          }
          continue;
        }

        if (indent === 8) {
          if (currentSchemaSub === 'enum' && trimmed.startsWith('- ')) {
            schema.enumValues.push(unquoteYamlScalar(trimmed.slice(2)));
          } else if (currentSchemaSub === 'required' && trimmed.startsWith('- ')) {
            schema.required.add(unquoteYamlScalar(trimmed.slice(2)));
          } else if (currentSchemaSub === 'properties' && trimmed.endsWith(':')) {
            currentPropName = unquoteYamlScalar(trimmed.slice(0, -1));
            schema.properties.set(currentPropName, {
              type: null,
              ref: null,
              nullable: false,
            });
          }
          continue;
        }

        if (indent === 10 && currentSchemaSub === 'properties' && currentPropName) {
          const prop = schema.properties.get(currentPropName);
          if (!prop) continue;
          if (trimmed.startsWith('type:')) {
            const val = trimmed.slice('type:'.length).trim();
            if (val) {
              prop.type = unquoteYamlScalar(val);
            }
          } else if (trimmed.startsWith('$ref:')) {
            const refVal = unquoteYamlScalar(trimmed.slice('$ref:'.length));
            const parts = refVal.split('/');
            prop.ref = parts[parts.length - 1] || null;
          } else if (trimmed.startsWith('nullable:')) {
            prop.nullable = trimmed.slice('nullable:'.length).trim() === 'true';
          }
          continue;
        }

        if (indent === 12 && currentSchemaSub === 'properties' && currentPropName) {
          const prop = schema.properties.get(currentPropName);
          if (prop && trimmed.startsWith('- ')) {
            const itemType = unquoteYamlScalar(trimmed.slice(2));
            if (itemType === 'null') {
              prop.nullable = true;
            } else if (!prop.type) {
              prop.type = itemType;
            }
          }
        }
      }
      continue;
    }

    if (topSection === 'paths') {
      if (indent === 2 && trimmed.endsWith(':')) {
        currentPath = unquoteYamlScalar(trimmed.slice(0, -1));
        currentMethod = null;
        currentOpSub = null;
        if (!paths.has(currentPath)) {
          paths.set(currentPath, new Map());
        }
        continue;
      }

      if (!currentPath) continue;

      if (indent === 4 && trimmed.endsWith(':')) {
        const candidate = trimmed.slice(0, -1).toLowerCase();
        if (HTTP_METHODS.has(candidate)) {
          currentMethod = candidate;
          currentOpSub = null;
          paths.get(currentPath).set(currentMethod, {
            operationId: null,
            summary: null,
            tags: [],
            scope: null,
            permission: null,
            entitlement: null,
          });
        } else {
          currentMethod = null;
          currentOpSub = null;
        }
        continue;
      }

      if (!currentMethod) continue;
      const op = paths.get(currentPath).get(currentMethod);

      if (indent === 6) {
        if (trimmed.startsWith('operationId:')) {
          op.operationId = unquoteYamlScalar(trimmed.slice('operationId:'.length));
          currentOpSub = null;
        } else if (trimmed.startsWith('summary:')) {
          op.summary = unquoteYamlScalar(trimmed.slice('summary:'.length));
          currentOpSub = null;
        } else if (trimmed.startsWith('x-scope:')) {
          op.scope = unquoteYamlScalar(trimmed.slice('x-scope:'.length));
          currentOpSub = null;
        } else if (trimmed.startsWith('x-permission:')) {
          op.permission = unquoteYamlScalar(trimmed.slice('x-permission:'.length));
          currentOpSub = null;
        } else if (trimmed.startsWith('x-entitlement:')) {
          op.entitlement = unquoteYamlScalar(trimmed.slice('x-entitlement:'.length));
          currentOpSub = null;
        } else if (trimmed === 'tags:') {
          currentOpSub = 'tags';
        } else {
          currentOpSub = null;
        }
        continue;
      }

      if (indent === 8 && currentOpSub === 'tags' && trimmed.startsWith('- ')) {
        op.tags.push(unquoteYamlScalar(trimmed.slice(2)));
      }
    }
  }

  return { openapiVersion, title, apiVersion, schemas, paths };
}

function mapPropertyTsType(prop, knownSchemaNames) {
  let base = 'unknown';
  if (prop.ref && knownSchemaNames.has(prop.ref)) {
    base = `OpenApiSchemas['${escapeTsString(prop.ref)}']`;
  } else {
    switch (prop.type) {
      case 'string':
        base = 'string';
        break;
      case 'integer':
      case 'number':
        base = 'number';
        break;
      case 'boolean':
        base = 'boolean';
        break;
      case 'array':
        base = 'unknown[]';
        break;
      case 'object':
        base = 'Record<string, unknown>';
        break;
      default:
        base = 'unknown';
    }
  }
  return prop.nullable ? `${base} | null` : base;
}

function buildGeneratedSource(spec, sourceSha256) {
  const schemaNames = Array.from(spec.schemas.keys());
  const schemaNameSet = new Set(schemaNames);
  const pathEntries = Array.from(spec.paths.entries());

  /** @type {Array<{ path: string; method: string; operationId: string | null; summary: string | null; tags: string[]; scope: string | null; permission: string | null; entitlement: string | null }>} */
  const operations = [];
  for (const [p, methodsMap] of pathEntries) {
    for (const [method, op] of methodsMap.entries()) {
      operations.push({ path: p, method, ...op });
    }
  }

  const out = [];
  out.push('/* eslint-disable */');
  out.push('// AUTO-GENERATED FILE — DO NOT EDIT MANUALLY.');
  out.push('// Regenerate with: pnpm openapi:generate');
  out.push(`// Source: docs/api/OPENAPI.yaml (sha256: ${sourceSha256})`);
  out.push('');
  out.push('export const OPENAPI_METADATA = {');
  out.push(`  openapi: '${escapeTsString(spec.openapiVersion)}',`);
  out.push(`  title: '${escapeTsString(spec.title)}',`);
  out.push(`  version: '${escapeTsString(spec.apiVersion)}',`);
  out.push(`  source_sha256: '${sourceSha256}',`);
  out.push(`  path_count: ${pathEntries.length},`);
  out.push(`  operation_count: ${operations.length},`);
  out.push(`  schema_count: ${schemaNames.length},`);
  out.push('} as const;');
  out.push('');
  out.push("export type OpenApiHttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';");
  out.push('');
  out.push('export interface OpenApiOperationMeta {');
  out.push('  readonly operation_id: string | null;');
  out.push('  readonly summary: string | null;');
  out.push('  readonly tags: readonly string[];');
  out.push('  readonly scope: string | null;');
  out.push('  readonly permission: string | null;');
  out.push('  readonly entitlement: string | null;');
  out.push('}');
  out.push('');
  out.push('export const OPENAPI_SCHEMA_NAMES = [');
  for (const name of schemaNames) {
    out.push(`  '${escapeTsString(name)}',`);
  }
  out.push('] as const;');
  out.push('');
  out.push('export type OpenApiSchemaName = (typeof OPENAPI_SCHEMA_NAMES)[number];');
  out.push('');
  out.push('export interface OpenApiSchemas {');
  for (const name of schemaNames) {
    const schema = spec.schemas.get(name);
    if (schema.enumValues.length > 0) {
      const union = schema.enumValues.map((v) => `'${escapeTsString(v)}'`).join(' | ');
      out.push(`  '${escapeTsString(name)}': ${union};`);
    } else if (schema.properties.size > 0) {
      out.push(`  '${escapeTsString(name)}': {`);
      for (const [propName, prop] of schema.properties.entries()) {
        const optional = schema.required.has(propName) ? '' : '?';
        const tsType = mapPropertyTsType(prop, schemaNameSet);
        out.push(`    '${escapeTsString(propName)}'${optional}: ${tsType};`);
      }
      out.push('  };');
    } else if (schema.type === 'string') {
      out.push(`  '${escapeTsString(name)}': string;`);
    } else if (schema.type === 'integer' || schema.type === 'number') {
      out.push(`  '${escapeTsString(name)}': number;`);
    } else if (schema.type === 'boolean') {
      out.push(`  '${escapeTsString(name)}': boolean;`);
    } else if (schema.type === 'array') {
      out.push(`  '${escapeTsString(name)}': unknown[];`);
    } else {
      out.push(`  '${escapeTsString(name)}': Record<string, unknown>;`);
    }
  }
  out.push('}');
  out.push('');
  out.push('export interface OpenApiPaths {');
  for (const [p, methodsMap] of pathEntries) {
    out.push(`  '${escapeTsString(p)}': {`);
    for (const [method, op] of methodsMap.entries()) {
      const opIdType = op.operationId ? `'${escapeTsString(op.operationId)}'` : 'null';
      out.push(`    ${method}: { operation_id: ${opIdType} };`);
    }
    out.push('  };');
  }
  out.push('}');
  out.push('');
  out.push('export type OpenApiPath = keyof OpenApiPaths;');
  out.push('');

  const opIds = operations
    .map((o) => o.operationId)
    .filter((id) => typeof id === 'string' && id.length > 0);
  if (opIds.length > 0) {
    out.push('export type OpenApiOperationId =');
    for (let i = 0; i < opIds.length; i += 1) {
      const sep = i === opIds.length - 1 ? ';' : '';
      out.push(`  | '${escapeTsString(opIds[i])}'${sep}`);
    }
  } else {
    out.push('export type OpenApiOperationId = string;');
  }
  out.push('');
  out.push('export const OPENAPI_OPERATIONS = [');
  for (const op of operations) {
    const tagsLiteral = `[${op.tags.map((t) => `'${escapeTsString(t)}'`).join(', ')}]`;
    const opIdLiteral = op.operationId ? `'${escapeTsString(op.operationId)}'` : 'null';
    const summaryLiteral = op.summary ? `'${escapeTsString(op.summary)}'` : 'null';
    const scopeLiteral = op.scope ? `'${escapeTsString(op.scope)}'` : 'null';
    const permLiteral = op.permission ? `'${escapeTsString(op.permission)}'` : 'null';
    const entLiteral = op.entitlement ? `'${escapeTsString(op.entitlement)}'` : 'null';
    out.push(
      `  { path: '${escapeTsString(op.path)}', method: '${op.method}', operation_id: ${opIdLiteral}, summary: ${summaryLiteral}, tags: ${tagsLiteral}, scope: ${scopeLiteral}, permission: ${permLiteral}, entitlement: ${entLiteral} },`,
    );
  }
  out.push('] as const;');
  out.push('');

  return out.join('\n');
}

function main() {
  const checkMode = process.argv.includes('--check');

  if (!fs.existsSync(OPENAPI_PATH)) {
    console.error(`[openapi:generate] Missing spec file: ${OPENAPI_PATH}`);
    process.exit(1);
  }

  const rawYaml = fs.readFileSync(OPENAPI_PATH, 'utf8');
  const normalizedYaml = rawYaml.replace(/\r\n/g, '\n');
  const sourceSha256 = crypto.createHash('sha256').update(normalizedYaml, 'utf8').digest('hex');

  const spec = parseOpenApiSpec(normalizedYaml);
  const generated = buildGeneratedSource(spec, sourceSha256);

  if (checkMode) {
    if (!fs.existsSync(OUTPUT_PATH)) {
      console.error(
        `[openapi:check] Drift detected: ${path.relative(ROOT_DIR, OUTPUT_PATH)} does not exist. Run "pnpm openapi:generate".`,
      );
      process.exit(1);
    }
    const existing = fs.readFileSync(OUTPUT_PATH, 'utf8').replace(/\r\n/g, '\n');
    if (existing !== generated) {
      console.error(
        `[openapi:check] Drift detected in ${path.relative(ROOT_DIR, OUTPUT_PATH)}. Run "pnpm openapi:generate" to sync.`,
      );
      process.exit(1);
    }
    console.log(
      `[openapi:check] OK — ${spec.paths.size} paths, ${spec.schemas.size} schemas match docs/api/OPENAPI.yaml.`,
    );
    return;
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, generated, 'utf8');
  console.log(
    `[openapi:generate] Wrote ${path.relative(ROOT_DIR, OUTPUT_PATH)} (${spec.paths.size} paths, ${spec.schemas.size} schemas).`,
  );
}

main();
