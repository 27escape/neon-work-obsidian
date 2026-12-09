---
title: "Office Move"
tags:
  - project
customer: contoso
started: 2026-11-23
due: 2027-02-26
completed:
status: inprogress
stage: fit-out
note: Example plan with three levels of subtasks
plan-prefix: om
---

# Office Move

Contoso moves its forty staff to a new floor. This plan shows subtasks three levels deep: a task, the tasks under it, and theirs. The indent is the link; nothing else is written for it. A ⛔ on a task holds back everything under it, and waiting for a task means waiting for the last thing under it.

## 1. Plan

- [x] #task Agree the move brief [duration:: 2d] 🆔 om-1 [owner:: [[@Alex Morgan]]] 🛫 2026-11-23 ✅ 2026-11-24
- [x] #task Survey the new floor [duration:: 3d] 🆔 om-2 ⛔ om-1 [owner:: [[@Jordan Lee]]] ✅ 2026-11-27
	- [x] #task Measure the rooms [duration:: 1d] 🆔 om-2a 🛫 2026-11-25 ✅ 2026-11-25
	- [x] #task Check the power and data points [duration:: 2d] 🆔 om-2b ⛔ om-2a ✅ 2026-11-27
		- [x] photograph the riser cupboard
		- [x] note the patch panel numbers

## 2. Fit-out

- [/] #task Fit out the floor [duration:: 10d] 🆔 om-3 ⛔ om-2
	- [/] #task Network 🆔 om-3a [owner:: [[@Jordan Lee]]]
		- [x] #task Order the switches [duration:: 1d] 🆔 om-3a1 🛫 2026-11-30 ✅ 2026-11-30
		- [ ] #task Cable the desks [duration:: 4d] 🆔 om-3a2 ⛔ om-3a1 🛫 2026-12-02 📅 2026-12-08
		- [ ] #task Fit the wireless access points [duration:: 2d] 🆔 om-3a3 ⛔ om-3a2 #risk
	- [ ] #task Furniture 🆔 om-3b [owner:: [[@Sam Taylor]]]
		- [ ] #task Choose the desks [duration:: 2d] 🆔 om-3b1 ⏳ 2026-12-01
		- [ ] #task Deliver and build the desks [duration:: 5d] 🆔 om-3b2 ⛔ om-3b1 📅 2026-12-14
		- [-] #task Reuse the old meeting table 🆔 om-3b3 ❌ 2026-11-30
	- [ ] #task Kitchen [duration:: 3d] 🆔 om-3c #blocked
		- [ ] ask the landlord about the water supply
		- [ ] get two quotes for the units

## 3. Move

- [ ] #task Moving week 🆔 om-4 ⛔ om-3 🛫 2027-01-11
	- [ ] #task Pack 🆔 om-4a [owner:: [[@Alex Morgan]]]
		- [ ] Pack the IT kit [duration:: 1d] [owner:: [[@Jordan Lee]]]
		- [ ] Pack the files and cupboards [duration:: 2d]
	- [ ] #task Move day 🆔 om-4b ⛔ om-4a #milestone
	- [ ] #task Unpack and test [duration:: 2d] 🆔 om-4c ⛔ om-4b #issue
- [~] #task Farewell party at the old office [duration:: 1d] 🆔 om-5
- [ ] #task Hand back the old floor [duration:: 1d] 🆔 om-6 ⛔ om-4 📅 2027-02-26 #decision

## Notes

- The two packing lines carry an owner and a duration but no task tag: under a task, that makes them subtasks (the third level).
- The checkboxes under *Kitchen* are its steps: they have no plan fields.
