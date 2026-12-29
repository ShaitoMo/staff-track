# StaffTrack

An internal ops tool for a multi-branch market chain: scheduling, task tracking, attendance, and coverage across branches.

## Language

### Text in two languages

**Word library**:
The built-in list of everyday supermarket words in English and Arabic. It covers a Role, Branch, Shift Period, Task or shelf-guide name entered in only one language, and fills in the other field on the forms. What a person typed always wins over it.
_Avoid_: Dictionary (that is the interface's own strings), Auto-translate

### People & Access

**User**:
A person with a login (phone + password) and exactly one Role. Covers the owner, managers, and staff (cashier, stocker, etc.) alike — there is no separate "employee" entity or flag anywhere in the system. A User's name and phone are changed by an Owner or Manager, not by the User themselves.
_Avoid_: Employee, Staff member (as a formal term)

**Role**:
A named permission level assigned to a User (e.g. owner, manager, cashier, stocker). Only `owner` and `manager` are enforced by name in code; every other role is treated uniformly as self-scoped, with no built-in distinction between e.g. cashier and stocker. Only the Owner creates Roles, and a Role's name is fixed once created; its Arabic name, which is display only, can be changed.
_Avoid_: Permission, Group

**Owner**:
The Role with unrestricted access across every Branch. Typically has no Branch link at all — the role itself is chain-wide, not tied to a location.
_Avoid_: Admin, Superuser

**Manager**:
The Role restricted to acting within their own linked Branch(es), via UserBranch. A Manager edits the Users at their Branches but doesn't create them; only the Owner adds a User.
_Avoid_: Supervisor

**Change password**:
A User replacing their own password, proving it's them with the current one. Their other signed-in devices are signed out.
_Avoid_: Update password, Set password

**Reset password**:
An owner or manager giving another User a new password, which they pass on in person. The User doesn't need to know the old one, and every device they were signed in on is signed out.
_Avoid_: Forgot password (there is no self-service recovery), Change password (that is the User's own)

### Locations

**Branch**:
One physical market location, with its own Registers and staffing.
_Avoid_: Store, Site, Location (as a formal term)

**UserBranch**:
The link between a User and a Branch they work at, optionally carrying a machine clock-in ID used to match Attendance imports. A User can be linked to more than one Branch; the owner role typically has none.
_Avoid_: Assignment, Employment

**Register**:
A checkout/point-of-sale station within a Branch, referenced by Shifts.
_Avoid_: Till, POS terminal

### Scheduling

**Shift**:
A scheduled block of time a User is assigned to work at a specific Branch and Register, optionally linked to a Shift Period.
_Avoid_: Schedule entry

**Shift Period**:
A named, reusable time window (e.g. "Morning") that is either chain-wide or specific to one Branch, used to define Coverage Requirements.
_Avoid_: Time slot

**Coverage Requirement**:
The target headcount for a given Branch, Role, and Shift Period — the basis for detecting a Coverage Gap.
_Avoid_: Staffing target

**Schedule Proposal**:
The auto-scheduler's suggested Shifts for one Branch's week, filling open Coverage Requirements. Not stored — it lives in the manager's browser until they approve it, and approving creates ordinary Shifts. Discarding leaves nothing behind.
_Avoid_: Draft schedule, Draft shift

**Scheduling Rule**:
A per-Branch limit that only the auto-scheduler follows: two Users it never puts on the same day and Shift Period ("keep apart"), or the only Shift Periods a User may be given there ("only these periods"). Strict — a rule leaves a slot short rather than bend. Shifts added by hand are not checked against it; an approved Schedule Proposal is, and a row that would break a rule is skipped.
_Avoid_: Constraint, Preference, Availability

**Coverage Gap**:
A computed shortfall where actual scheduled/attended headcount falls below a Branch's Coverage Requirement for a period. Not a stored record — derived on read.
_Avoid_: Understaffing

### Tasks

**Task**:
A definition of work to be done — one-off or recurring — assigned either to a specific User or to everyone holding a given Role at a Branch.
_Avoid_: To-do

**Task Instance**:
One dated occurrence of a Task, with its own status lifecycle (pending → completed → verified/rejected) and a required photo on completion. It keeps the User it was for: reassigning the Task moves only the work still to be done, so a missed day stays with whoever missed it.
_Avoid_: Occurrence, Checklist item

### Attendance

**Attendance**:
One recorded stretch of work for a User at a Branch: a clock-in and a clock-out, sourced from a CSV/Excel import, a machine feed, or manual entry. Either end can be missing — the machine logged a clock-out with no clock-in, or nobody clocked out — until a manager adds it; it is compared against the User's Shifts to judge late, left early, or no-show.
_Avoid_: Time log, Punch

### Record

**Profile**:
The page an Owner or Manager opens on one User: their details, then a month of their Shifts against Attendance and their Task Instances. It holds only what was theirs: Tasks given to them by name, and Role Tasks they did. A Role Task nobody did is on no one's.
_Avoid_: Employee record, Scorecard

### Audit

**Audit Entry**:
A record of one thing a User did: who, when, at which Branch, and what changed, with names as they were at the time. A bulk action such as copying a week is one entry. A failed sign-in is one too, though nobody is known to have done it. Never edited, and deleted after 12 months.
_Avoid_: Log line, Activity, History
