import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const fixtureText = fs.readFileSync(path.join(here, 'artex.json'), 'utf8')
const exercise = fs.readFileSync(path.join(here, 'exercise.md'), 'utf8')
const data = JSON.parse(fixtureText)

const failures = []
let passed = 0
function check(ok, label) {
  if (ok) {
    passed++
    console.log('PASS', label)
  } else {
    failures.push(label)
    console.log('FAIL', label)
  }
}
const unique = list => new Set(list).size === list.length
const iso = value => typeof value === 'string' && !Number.isNaN(Date.parse(value))

// Fictional data only.
check(data.fictional === true, 'fixture is marked fictional')
check(typeof data.notice === 'string' && data.notice.length > 0, 'fixture has a fictional-data notice')
const forbiddenKey = /\b(token|password|secret|credential|email|account|login|apikey)\b/i
const credentialKey = /\b(password|token|secret|apikey)\b/i
const emailLike = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
function walk(value, visit) {
  if (Array.isArray(value)) value.forEach(item => walk(item, visit))
  else if (value && typeof value === 'object')
    for (const [key, item] of Object.entries(value)) {
      visit(key, item)
      walk(item, visit)
    }
}
let badKey = ''
let badValue = ''
walk(data, (key, value) => {
  if (forbiddenKey.test(key)) badKey = key
  if (typeof value === 'string' && credentialKey.test(key + ' ' + value)) badValue = value
})
check(!badKey, 'no account or credential fields')
check(!badValue && !emailLike.test(fixtureText), 'no credential values or email addresses')

// Structure.
const {checkouts, contributions, questions, recovery} = data
check(Array.isArray(checkouts) && Array.isArray(contributions) && Array.isArray(questions), 'main lists exist')
check(unique(checkouts.map(c => c.id)), 'checkout ids are unique')
check(unique(contributions.map(c => c.id)), 'contribution ids are unique')
check(unique(questions.map(q => q.id)), 'question ids are unique')
check(contributions.every(c => c.projectId === data.project.id), 'all contributions belong to one project')
check(
  contributions.filter(c => c.kind === 'commit').every(c => /^[0-9a-f]{40}$/.test(c.commit)),
  'commit hashes are 40 hex characters'
)
check(
  checkouts.every(c => iso(c.lastSeen)) && contributions.every(c => iso(c.observedAt)) && questions.every(q => iso(q.askedAt)),
  'timestamps are valid ISO dates'
)

// Card facts: four contributions, two forks, one unpushed edit, one old unanswered question.
check(contributions.length === 4, 'exactly four contributions')
const forks = new Set(contributions.map(c => c.fork).filter(Boolean))
check(forks.size === 2, 'exactly two forks: ' + [...forks].join(', '))
const unpushed = contributions.filter(c => c.kind === 'unpushed-edit')
check(unpushed.length === 1 && unpushed[0].pushed === false, 'exactly one unpushed edit')
const openQuestions = questions.filter(q => q.unanswered && q.answers.length === 0)
const generated = Date.parse(data.generatedAt)
check(openQuestions.length === 1, 'exactly one unanswered question')
const old = openQuestions[0]
const ageDays = (generated - Date.parse(old.askedAt)) / 86400000
check(ageDays >= 7, 'unanswered question is old (' + Math.floor(ageDays) + ' days)')
check(unique(openQuestions.map(q => q.id)) && questions.every(q => q.answers.length >= 0), 'questions are well formed')

// Derive the recovery answer from the data, then compare it with the recovery block.
const unfinished = contributions.filter(c => c.state === 'unfinished')
check(unfinished.length === 1, 'one contribution is marked unfinished')
const target = unfinished[0]
const edit = unpushed[0]
check(target && edit && target.checkoutId === edit.checkoutId && target.branch === edit.branch, 'unpushed edit sits on the unfinished change')
check(target && target.linkedQuestionIds.includes(old.id), 'unanswered question is linked to the unfinished change')
const targetCheckout = checkouts.find(c => c.id === target.checkoutId)
check(targetCheckout && targetCheckout.clean === false, 'unfinished checkout is not clean')

check(recovery.unfinishedContributionId === target.id, 'recovery names the unfinished contribution')
check(recovery.localEditId === edit.id, 'recovery names the unpushed edit')
check(recovery.location === edit.files[0], 'recovery names the edited file location')
check(recovery.checkoutId === target.checkoutId, 'recovery names the checkout')
check(recovery.branch === target.branch, 'recovery names the branch')
check(recovery.questionId === old.id, 'recovery names the old question')
check(typeof recovery.nextAction?.id === 'string' && recovery.nextAction.text.length > 0, 'recovery has a next action')
check(recovery.nextAction.text.toLowerCase().includes(old.id) || recovery.nextAction.text.toLowerCase().includes('question'), 'next action starts from the old question')

// The 15-second UI test must stay pending until a human times it.
check(recovery.targetSeconds === 15, 'target is 15 seconds')
check(recovery.timedUiTest?.status === 'pending', 'timed UI test is recorded as pending')

// The exercise stays in sync with the fixture.
check(exercise.includes(recovery.unfinishedContributionId), 'exercise names the unfinished contribution')
check(exercise.includes(recovery.location), 'exercise names the location')
check(exercise.includes(recovery.branch), 'exercise names the branch')
check(exercise.includes(recovery.nextAction.id), 'exercise names the next action')
check(exercise.includes('pending') && exercise.includes('15'), 'exercise keeps the 15-second test pending')

if (failures.length) {
  console.error('\n' + failures.length + ' check(s) failed:')
  failures.forEach(f => console.error(' -', f))
  process.exit(1)
}
console.log('\nAll ' + passed + ' checks passed.')
