# 09 Requirements Traceability Matrix

| Item | Value |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-09 |
| Version | 1.0 |
| Date | 2026-12-19 |
| Chinese version | [../zh/09-traceability-matrix.md](../zh/09-traceability-matrix.md) (authoritative) |

> This document maps every requirement in [02 Software Requirements Specification](02-requirements.md) to design sections and to the cases in [08 Test Case Specification](08-test-cases.md). For what each requirement says, see 02.

## 1. How to read it

- **Design** gives document number and section: `03 §5.1` is section 5.1 of [03 High-Level Design](03-high-level-design.md); 04 is [Database Design](04-database-design.md), 05 [Interface Design](05-interface-design.md), 07 [Detailed Design](07-detailed-design.md); 06 is followed by a screen ID, so `06 A04` is the article editor in [UI Design](06-ui-design.md).
- **Test cases** come from the requirement column of each case in 08, plus a few non-functional requirements that cases cover indirectly (such as NFR-AVL-04).
- A requirement with no case gives the reason under **Notes**.
- `docs/tools/build-traceability.py` generates this table from 02 and 08; run it again after changing either. It checks three things: every requirement 08 names exists in 02; every requirement in 02 has a design section; every case in 08 traces back to at least one requirement.

## 2. Coverage

| Category | Requirements | With test cases | Without test cases |
|---|---|---|---|
| Constraints | 8 | 4 | 4 |
| Public blog | 18 | 16 | 2 |
| Admin | 14 | 14 | 0 |
| Shared Reading | 16 | 16 | 0 |
| AI Daily | 11 | 11 | 0 |
| Shared-article pipeline | 15 | 14 | 1 |
| Deployment and operations | 9 | 8 | 1 |
| Non-functional requirements | 34 | 27 | 7 |
| Total | 125 | 110 | 15 |

Requirements without cases are the 4 functional requirements not implemented (FR-BLOG-17, FR-BLOG-18, FR-PIP-15, FR-OPS-09), the 2 non-functional requirements not implemented (NFR-SEC-10, NFR-MNT-04), and constraints and non-functional requirements ensured by bills, platform terms or the design itself, where a test case does not fit. Each reason is in the Notes column below. 08 has 114 cases in all.

## 3. Matrix

### Constraints

| ID | Design | Test cases | Notes |
|---|---|---|---|
| CON-01 | 03 §1.2 | — | A scope constraint, ensured by the design |
| CON-02 | 03 §3.3 | — | Checked on the monthly bills |
| CON-03 | 03 §6.2 | TC-OPS-14 |  |
| CON-04 | 03 §3.2 | — | A deployment constraint, ensured by the design |
| CON-05 | 03 §3.3 | — | Platform terms |
| CON-06 | 05 §8 | TC-SHR-27 |  |
| CON-07 | 07 §7.1 | TC-PIP-06 |  |
| CON-08 | 04 §2.3 | TC-BLOG-02, TC-ADM-07 |  |

### Public blog

| ID | Priority | Status | Design | Test cases | Notes |
|---|---|---|---|---|---|
| FR-BLOG-01 | Must | Implemented | 06 P01; 07 §3.2 | TC-BLOG-01 |  |
| FR-BLOG-02 | Must | Implemented | 05 §2.4; 06 P02; 07 §3.2 | TC-BLOG-02, TC-BLOG-03, TC-BLOG-04, TC-BLOG-05 |  |
| FR-BLOG-03 | Must | Implemented | 06 P03; 07 §3.3 | TC-BLOG-06, TC-BLOG-07 |  |
| FR-BLOG-04 | Should | Implemented | 06 P03; 07 §1 | TC-BLOG-08 |  |
| FR-BLOG-05 | Should | Implemented | 05 §2.4; 06 P03; 07 §2.3 | TC-BLOG-09 |  |
| FR-BLOG-06 | Should | Implemented | 05 §2.4; 07 §2.3 | TC-BLOG-10 |  |
| FR-BLOG-07 | Could | Implemented | 07 §3.3 | TC-BLOG-11 |  |
| FR-BLOG-08 | Should | Implemented | 06 P04; 07 §3.2 | TC-BLOG-04 |  |
| FR-BLOG-09 | Should | Implemented | 04 §2.2; 05 §2.5; 06 P05, P06 | TC-BLOG-12 |  |
| FR-BLOG-10 | Must | Implemented | 05 §2.6; 06 P07, P08 | TC-BLOG-13 |  |
| FR-BLOG-11 | Must | Implemented | 05 §2.9; 06 P09 | TC-BLOG-14 |  |
| FR-BLOG-12 | Must | Implemented | 05 §2.8; 06 P10; 07 §2.4, §3.4 | TC-BLOG-15, TC-BLOG-16 |  |
| FR-BLOG-13 | Should | Implemented | 06 §1.1 | TC-BLOG-17 |  |
| FR-BLOG-14 | Could | Implemented | 06 §1.1; 07 §3.7 | TC-BLOG-18 |  |
| FR-BLOG-15 | Must | Implemented | 06 P11 | TC-BLOG-19 |  |
| FR-BLOG-16 | Should | Implemented | 03 §2.3 | TC-BLOG-20 |  |
| FR-BLOG-17 | Should | Not implemented | — | — | Not implemented, no cases |
| FR-BLOG-18 | Could | Not implemented | — | — | Not implemented, no cases |

### Admin

| ID | Priority | Status | Design | Test cases | Notes |
|---|---|---|---|---|---|
| FR-ADM-01 | Must | Implemented | 03 §5.3; 05 §2.3; 06 A01; 07 §2.2 | TC-ADM-01, TC-ADM-02, TC-ADM-03 |  |
| FR-ADM-02 | Must | Implemented | 04 §2.2; 07 §2.1 | TC-ADM-04 |  |
| FR-ADM-03 | Must | Implemented | 05 §2.3; 06 A10 | TC-ADM-05 |  |
| FR-ADM-04 | Could | Implemented | 06 A02 | TC-ADM-06 |  |
| FR-ADM-05 | Must | Implemented | 05 §2.4; 06 A03; 07 §3.5 | TC-ADM-07, TC-ADM-08 |  |
| FR-ADM-06 | Must | Implemented | 06 A04, A05; 07 §3.3, §3.6 | TC-ADM-09, TC-ADM-10 |  |
| FR-ADM-07 | Must | Implemented | 04 §2.3; 05 §2.4; 07 §2.3 | TC-ADM-11, TC-ADM-12 |  |
| FR-ADM-08 | Should | Implemented | 04 §2.3; 07 §2.3 | TC-ADM-13 |  |
| FR-ADM-09 | Must | Implemented | 03 §5.4; 05 §3, §5; 06 A04 | TC-ADM-14, TC-ADM-15 |  |
| FR-ADM-10 | Must | Implemented | 05 §2.6; 06 A07 | TC-ADM-16 |  |
| FR-ADM-11 | Must | Implemented | 05 §2.7; 06 A08 | TC-ADM-17 |  |
| FR-ADM-12 | Should | Implemented | 04 §2.3; 05 §2.5; 06 A06 | TC-ADM-18 |  |
| FR-ADM-13 | Must | Implemented | 05 §2.9; 06 A09 | TC-ADM-19 |  |
| FR-ADM-14 | Should | Implemented | 05 §4; 07 §3.5 | TC-ADM-20 |  |

### Shared Reading

| ID | Priority | Status | Design | Test cases | Notes |
|---|---|---|---|---|---|
| FR-SHR-01 | Must | Implemented | 03 §2.3; 07 §4.3 | TC-SHR-01 |  |
| FR-SHR-02 | Must | Implemented | 05 §6; 06 S01; 07 §4.3 | TC-SHR-02, TC-SHR-06, TC-SHR-12 |  |
| FR-SHR-03 | Must | Implemented | 03 §5.6, §6.2; 07 §4.2 | TC-SHR-03, TC-SHR-04, TC-SHR-05, TC-SHR-30 |  |
| FR-SHR-04 | Must | Implemented | 05 §6; 07 §4.2 | TC-SHR-07, TC-SHR-08, TC-SHR-09 |  |
| FR-SHR-05 | Must | Implemented | 06 S02; 07 §4.1 | TC-SHR-13 |  |
| FR-SHR-06 | Should | Implemented | 06 S02; 07 §4.3 | TC-SHR-14 |  |
| FR-SHR-07 | Should | Implemented | 07 §3.4, §4.3 | TC-SHR-15 |  |
| FR-SHR-08 | Must | Implemented | 06 S03; 07 §4.3 | TC-SHR-16 |  |
| FR-SHR-09 | Could | Implemented (its source, the X crawler, is not) | 04 §4.5; 06 S03 | TC-SHR-17 |  |
| FR-SHR-10 | Should | Implemented | 06 S03; 07 §4.3 | TC-SHR-18, TC-SHR-30 |  |
| FR-SHR-11 | Must | Implemented | 07 §3.3 | TC-SHR-19 |  |
| FR-SHR-12 | Should | Implemented | 04 §3; 05 §6; 07 §4.2, §4.3 | TC-SHR-20, TC-SHR-21, TC-SHR-22 |  |
| FR-SHR-13 | Must | Implemented | 04 §5; 07 §4.1 | TC-SHR-23, TC-SHR-29 |  |
| FR-SHR-14 | Should | Implemented | 07 §4.1 | TC-SHR-24 |  |
| FR-SHR-15 | Must | Implemented | 03 §6.2; 07 §4.2 | TC-BLOG-16, TC-SHR-25 |  |
| FR-SHR-16 | Should | Implemented | 04 §3; 05 §6; 06 S02, S03; 07 §4.1, §4.2, §4.3 | TC-SHR-28, TC-SHR-29 |  |

### AI Daily

| ID | Priority | Status | Design | Test cases | Notes |
|---|---|---|---|---|---|
| FR-DLY-01 | Must | Partly: GitHub's schedule often starts hours late, so arrival before 08:30 is not met (12 §1.2) | 03 §5.5; 07 §6.4 | TC-DLY-01 |  |
| FR-DLY-02 | Must | Implemented | 07 §6.3 | TC-DLY-02 |  |
| FR-DLY-03 | Must | Implemented | 05 §12; 07 §6.2 | TC-DLY-03 |  |
| FR-DLY-04 | Must | Implemented | 04 §4.2; 07 §6.3 | TC-DLY-04 |  |
| FR-DLY-05 | Must | Implemented | 07 §6.3 | TC-DLY-05 |  |
| FR-DLY-06 | Must | Implemented | 05 §11; 07 §6.3 | TC-DLY-06 |  |
| FR-DLY-07 | Must | Implemented | 07 §6.3 | TC-DLY-07 |  |
| FR-DLY-08 | Must | Implemented | 05 §10; 07 §6.2 | TC-DLY-08 |  |
| FR-DLY-09 | Should | Implemented | 04 §4.1; 07 §6.2 | TC-DLY-09 |  |
| FR-DLY-10 | Must | Implemented | 07 §6.2, §8 | TC-DLY-10 |  |
| FR-DLY-11 | Should | Implemented | 07 §6.3 | TC-DLY-11 |  |

### Shared-article pipeline

| ID | Priority | Status | Design | Test cases | Notes |
|---|---|---|---|---|---|
| FR-PIP-01 | Must | Implemented | 04 §4.3; 07 §6.2 | TC-PIP-01 |  |
| FR-PIP-02 | Must | Implemented | 04 §4.4; 07 §7.1 | TC-PIP-02, TC-PIP-15 |  |
| FR-PIP-03 | Must | Implemented | 07 §7.1 | TC-PIP-03 |  |
| FR-PIP-04 | Must | Implemented | 07 §7.1 | TC-PIP-04 |  |
| FR-PIP-05 | Must | Implemented | 07 §7.2 | TC-PIP-05 |  |
| FR-PIP-06 | Must | Implemented | 07 §7.1 | TC-PIP-06 |  |
| FR-PIP-07 | Must | Implemented | 07 §7.3 | TC-PIP-07 |  |
| FR-PIP-08 | Should | Implemented | 04 §4.4; 07 §7.4 | TC-PIP-08 |  |
| FR-PIP-09 | Should | Implemented | 07 §7.1 | TC-PIP-09 |  |
| FR-PIP-10 | Must | Implemented | 04 §4.5; 05 §8; 07 §7.5 | TC-PIP-10 |  |
| FR-PIP-11 | Must | Implemented | 03 §5.5; 05 §9 | TC-PIP-11 |  |
| FR-PIP-12 | Must | Implemented | 05 §10; 07 §7.1 | TC-PIP-12 |  |
| FR-PIP-13 | Should | Implemented | 07 §7.1 | TC-PIP-13 |  |
| FR-PIP-14 | Could | Implemented | 07 §7.6 | TC-PIP-14 |  |
| FR-PIP-15 | Should | Not implemented (phase three) | — | — | Not implemented, no cases |

### Deployment and operations

| ID | Priority | Status | Design | Test cases | Notes |
|---|---|---|---|---|---|
| FR-OPS-01 | Must | Implemented | 03 §5.5; 07 §5.2 | TC-OPS-01 |  |
| FR-OPS-02 | Must | Implemented | 07 §5.1 | TC-OPS-02 |  |
| FR-OPS-03 | Must | Implemented | 07 §5.2 | TC-OPS-03 |  |
| FR-OPS-04 | Must | Implemented | 05 §7; 07 §5.2 | TC-OPS-04 |  |
| FR-OPS-05 | Should | Implemented | 07 §5.2 | TC-OPS-05 |  |
| FR-OPS-06 | Must | Implemented | 03 §3.1 | TC-OPS-06 |  |
| FR-OPS-07 | Must | Implemented | 04 §2.4; 07 §2.1 | TC-OPS-07 |  |
| FR-OPS-08 | Should | Implemented | 04 §5; 07 §5.3 | TC-OPS-08 |  |
| FR-OPS-09 | Could | Not implemented (planned after 2026-12-24) | 07 §5.1 | — | Not implemented, no cases |

### Non-functional requirements

| ID | Status | Design | Test cases | Notes |
|---|---|---|---|---|
| NFR-PERF-01 | Implemented | 03 §2.3, §7 | TC-OPS-10 |  |
| NFR-PERF-02 | Implemented (accepted) | 03 §7 | — | An accepted limitation, not tested |
| NFR-PERF-03 | Implemented | 03 §7 | TC-OPS-12 |  |
| NFR-AVL-01 | Implemented | 03 §7 | TC-OPS-10 |  |
| NFR-AVL-02 | Implemented | 03 §7 | TC-OPS-11 |  |
| NFR-AVL-03 | Partly: every run posts a card, but when the schedule slips into the next day, that day has no card and no alert (2026-12-01, 12-15; 12 §1.2) | 07 §6.2 | TC-DLY-10 |  |
| NFR-AVL-04 | Implemented | 07 §8 | TC-DLY-03, TC-PIP-04, TC-PIP-07 |  |
| NFR-ACC-01 | Implemented; real mainland speed to be measured after the author moves back | 03 §3.2 | TC-OPS-15 |  |
| NFR-ACC-02 | Partly implemented (the fallback plan is not built) | 03 §3.2, §8 | — | Partly implemented: the subdomain is in use, the VPN fallback needs no test, the migration plan is not built |
| NFR-SEC-01 | Implemented | 03 §6.1 | TC-DLY-13, TC-OPS-14 |  |
| NFR-SEC-02 | Implemented | 07 §2.1 | TC-ADM-04, TC-OPS-09 |  |
| NFR-SEC-03 | Implemented | 03 §5.3; 07 §2.2 | TC-ADM-01 |  |
| NFR-SEC-04 | Implemented | 03 §6.3; 07 §2.2 | TC-ADM-21 |  |
| NFR-SEC-05 | Implemented | 07 §4.2 | TC-SHR-04, TC-SHR-08, TC-SHR-10 |  |
| NFR-SEC-06 | Implemented | 03 §6.1; 07 §4.2 | TC-SHR-05, TC-SHR-11 |  |
| NFR-SEC-07 | Implemented | 05 §3, §5 | TC-ADM-15 |  |
| NFR-SEC-08 | Implemented | 07 §3.3 | TC-BLOG-11, TC-SHR-19 |  |
| NFR-SEC-09 | Implemented | 03 §6.1 | TC-OPS-14 |  |
| NFR-SEC-10 | Not implemented (known gap) | 03 §8 | — | Not implemented (known gap) |
| NFR-PRV-01 | Implemented | 03 §6.2 | TC-SHR-25, TC-SHR-26 |  |
| NFR-PRV-02 | Implemented | 06 S03 | TC-SHR-18 |  |
| NFR-PRV-03 | Implemented | 07 §5.3 | TC-OPS-08 |  |
| NFR-MNT-01 | Implemented | 03 §7 | TC-DLY-11 |  |
| NFR-MNT-02 | Implemented | 07 §6.2 | TC-DLY-12 |  |
| NFR-MNT-03 | Implemented | 03 §7 | — | The automated tests themselves, see 08 §2.3 |
| NFR-MNT-04 | Not implemented | 03 §8 | — | Not implemented (known gap) |
| NFR-MNT-05 | Implemented | 05 §8; 07 §7.5 | TC-SHR-27 |  |
| NFR-PRT-01 | Implemented | 04 §5 | TC-OPS-08 |  |
| NFR-CST-01 | Implemented | 03 §3.3 | — | Checked on the monthly bills, no case |
| NFR-CST-02 | Implemented | 07 §7.4 | TC-PIP-08 |  |
| NFR-CAP-01 | Implemented | 07 §4.1 | TC-OPS-13 |  |
| NFR-CAP-02 | Implemented | 03 §7 | — | Checked on monthly Actions usage, no case |
| NFR-OBS-01 | Implemented | 07 §5.2, §8 | TC-OPS-05 |  |
| NFR-OBS-02 | Implemented | 04 §4.1 | TC-DLY-09, TC-PIP-13 |  |

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition |
