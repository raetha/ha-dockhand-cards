// Static checks of the GitHub Actions workflows: what CodeQL would flag, and
// the rules docs/development.md sets for them. The same checks as ha-dockhand's
// tests/test_workflows.py.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const DIR = new URL('../.github/workflows/', import.meta.url);

const workflows = readdirSync(DIR)
  .filter((file) => /\.ya?ml$/.test(file))
  .map((file) => ({ file, workflow: parse(readFileSync(new URL(file, DIR), 'utf8')) }));

const jobs = workflows.flatMap(({ file, workflow }) =>
  Object.entries(workflow.jobs ?? {}).map(([id, job]) => ({ where: `${file}/${id}`, job }))
);

const steps = jobs.flatMap(({ where, job }) => (job.steps ?? []).map((step) => ({ where, job, step })));

describe('GitHub Actions workflows', () => {
  it('have triggers and jobs', () => {
    expect(workflows).not.toEqual([]);
    expect(workflows.filter(({ workflow }) => !workflow.on || !workflow.jobs).map(({ file }) => file)).toEqual([]);
  });

  it('give every job its own permissions, never write-all', () => {
    const bad = jobs.filter(({ job }) => job.permissions === undefined || job.permissions === 'write-all');
    expect(bad.map(({ where }) => where)).toEqual([]);
  });

  it('pin every action to a full commit SHA', () => {
    const unpinned = steps.filter(
      ({ step }) => step.uses && !step.uses.startsWith('./') && !/^[^@]+@[0-9a-f]{40}$/.test(step.uses)
    );
    expect(unpinned.map(({ where, step }) => `${where}: ${step.uses}`)).toEqual([]);
  });

  it('keep ${{ }} out of run: scripts, where it can inject code (pass values through env:)', () => {
    const risky = steps.filter(({ step }) => step.run?.includes('${{'));
    expect(risky.map(({ where, step }) => `${where}: ${step.name ?? step.run}`)).toEqual([]);
  });

  it('keep credentials on a checkout only in a job that pushes', () => {
    const kept = steps.filter(
      ({ job, step }) =>
        step.uses?.startsWith('actions/checkout@') &&
        step.with?.['persist-credentials'] !== false &&
        !job.steps.some((other) => other.run?.includes('git push'))
    );
    expect(kept.map(({ where }) => where)).toEqual([]);
  });

  it('have `CI passed`, the one check the ruleset requires, wait for every check job', () => {
    const { ci, ...others } = workflows.find(({ file }) => file === 'build.yml').workflow.jobs;
    const checks = Object.keys(others).filter((id) => !others[id].if);
    expect(ci.name).toBe('CI passed');
    expect(ci.if).toBe('always()');
    expect([...ci.needs].sort()).toEqual(checks.sort());
  });
});
