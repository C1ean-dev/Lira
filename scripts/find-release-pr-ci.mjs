import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'

const requiredJobs = [
  'Verify RNNoise Rust WASM',
  'Unit and Core Browser Tests',
  'Windows Installer Tests',
]
const isSuccessful = item => item.status === 'completed' && item.conclusion === 'success'

export async function findMergedPullRequest({ repository, sha, get }) {
  const pulls = await get(`/repos/${repository}/commits/${sha}/pulls`)
  return pulls.find(candidate => candidate.merged_at && candidate.merge_commit_sha === sha &&
    candidate.base.ref === 'main' && candidate.base.repo.full_name.toLowerCase() === repository.toLowerCase())
}

export function createGitHubGetter(apiUrl, token) {
  return async route => {
    const response = await fetch(`${apiUrl}${route}`, {
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) throw new Error(`GitHub API returned HTTP ${response.status}`)
    return response.json()
  }
}

export async function findApprovedPrRun({ repository, sha, tree, get }) {
  const pull = await findMergedPullRequest({ repository, sha, get })
  if (!pull) return null

  const root = `/repos/${repository}`
  const query = new URLSearchParams({ event: 'pull_request', head_sha: pull.head.sha })
  const { workflow_runs: runs } = await get(`${root}/actions/workflows/ci.yml/runs?${query}`)
  const run = runs.filter(candidate => candidate.event === 'pull_request' && candidate.head_sha === pull.head.sha &&
    candidate.pull_requests.some(associated => associated.number === pull.number))
    .sort((a, b) => b.run_number - a.run_number)[0]
  if (!run || !isSuccessful(run)) return null

  const runPath = `${root}/actions/runs/${run.id}`
  const name = `lira-pr-ci-${pull.number}-${run.run_attempt}-${tree}`
  const [artifactList, jobList] = await Promise.all([
    get(`${runPath}/artifacts?${new URLSearchParams({ name })}`),
    get(`${runPath}/attempts/${run.run_attempt}/jobs`),
  ])
  // The artifact name identifies the tree from checkout. Only its metadata is needed.
  const testedSameTree = artifactList.artifacts.some(artifact => artifact.name === name && artifact.expired === false)
  const passedAllJobs = requiredJobs.every(name => jobList.jobs.some(job => job.name === name && isSuccessful(job)))
  return testedSameTree && passedAllJobs ? { pull: pull.number, run: run.id, attempt: run.run_attempt } : null
}

async function main() {
  const { GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_API_URL, GITHUB_OUTPUT, GH_TOKEN } = process.env
  let approved
  try {
    const tree = execFileSync('git', ['rev-parse', `${GITHUB_SHA}^{tree}`], { encoding: 'utf8' }).trim()
    const get = createGitHubGetter(GITHUB_API_URL, GH_TOKEN)
    approved = await findApprovedPrRun({ repository: GITHUB_REPOSITORY, sha: GITHUB_SHA, tree, get })
  } catch (error) {
    console.warn(`Could not verify PR CI: ${error.message}`)
  }
  console.log(approved
    ? `Reusing CI from PR #${approved.pull}, run ${approved.run}, attempt ${approved.attempt}.`
    : 'Running release tests because equivalent PR CI could not be verified.')
  appendFileSync(GITHUB_OUTPUT, `reuse=${Boolean(approved)}\n`)
}

if (import.meta.main) await main()
