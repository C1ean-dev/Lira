import { createGitHubGetter, findMergedPullRequest } from './find-release-pr-ci.mjs'

const releaseNotesHeading = '## O que mudou nesta versão'

export async function findReleaseNotes({ repository, sha, get }) {
  const pull = await findMergedPullRequest({ repository, sha, get })
  const lines = pull?.body?.split(/\r?\n/) ?? []
  const heading = lines.findIndex(line => line.trimEnd() === releaseNotesHeading)
  if (heading === -1) return null

  const nextHeading = lines.findIndex((line, index) => index > heading && /^#{1,2}\s/.test(line))
  const notes = lines.slice(heading + 1, nextHeading === -1 ? undefined : nextHeading).join('\n').trim()
  return notes || null
}

if (import.meta.main) {
  const { GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_API_URL, GH_TOKEN } = process.env
  const notes = await findReleaseNotes({
    repository: GITHUB_REPOSITORY,
    sha: GITHUB_SHA,
    get: createGitHubGetter(GITHUB_API_URL, GH_TOKEN),
  })
  if (notes) process.stdout.write(notes)
}
