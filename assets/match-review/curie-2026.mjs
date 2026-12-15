export const teamNumber = 30316;

export const teams = {
  7935: 'The Dragons 2.0',
  8099: 'Hanford Falcons',
  11990: 'Run_Kano',
  17103: 'Falcon Gold',
  18215: 'WISARDs with Cattitude',
  19589: 'Falcons Robotics',
  20654: 'Lightning Robotics',
  22271: 'Delta Force',
  22347: 'Peregrine Robotics – White',
  23795: 'Scottie Tech',
  25984: 'Brave Robotics of Kamiakin',
  26021: 'MechFUNK Jrs',
  26165: 'Freeman Scotties',
  27059: 'H3MS Mustangs',
  30316: 'Evergreen Dynamics',
  30392: "Lion's Spark",
  32498: 'Chewelah Cougars',
  36442: 'Sage Robotics',
};

export const drivers = { isaac: 'Isaac', sami: 'Sami' };

export const curie = {
  id: '2026-USWACULT',
  season: 'BIOBUZZ 2026–2027',
  name: 'Curie League Tournament',
  date: '2026-12-12',
  venue: 'Southridge High School',
  city: 'Kennewick, WA',
  participants: 23,
  qualificationRank: 5,
  advancementRank: 1,
  advancementPoints: { Qualification: 13, 'Alliance selection': 19, Playoffs: 20, Judging: 60 },
  award: 'Inspire Award · First Place',
  playoffFinish: 'Finalist',
  advancedTo: 'Washington State Championship',
  officialUrl: 'https://ftc-events.firstinspires.org/2026/USWACULT',
  streams: { 1: 'bT_saacrYdc', 2: 'qbKrCsdIN2U' },
  teleopDetailLabel: 'TeleOp hive',
  // Source: coaching hand-off for scheduled times, drivers and video starts.
  // Playoff fields come from the archive assignments. Scores are alliance totals.
  // FIRST match scorecards report TIPS separately for Auto and TeleOp by alliance.
  matches: [
    {
      label: 'Q3', phase: 'Qualification', scheduled: '11:28 AM', field: 1, driver: 'sami', start: 2087,
      red: [23795, 30316], blue: [19589, 36442], redScore: 31, blueScore: 208,
      scoring: { auto: 31, teleop: 0, teleopDetail: 0, penalties: 0 },
      hiveTips: { red: { auto: 1, teleop: 0 }, blue: { auto: 1, teleop: 8 } },
      context: 'Electrical failure early in TeleOp. Evergreen Dynamics was unable to participate meaningfully for the rest of TeleOp.',
      excludeFromDriverComparison: true,
    },
    {
      label: 'Q10', phase: 'Qualification', scheduled: '1:04 PM', field: 2, driver: 'isaac', start: 8540,
      red: [26021, 26165], blue: [30316, 8099], redScore: 44, blueScore: 123,
      scoring: { auto: 33, teleop: 90, teleopDetail: 80, penalties: 0 },
      hiveTips: { red: { auto: 0, teleop: 1 }, blue: { auto: 1, teleop: 4 } },
    },
    {
      label: 'Q13', phase: 'Qualification', scheduled: '1:24 PM', field: 1, driver: 'sami', start: 9831,
      red: [22271, 27059], blue: [30316, 17103], redScore: 43, blueScore: 123,
      scoring: { auto: 36, teleop: 87, teleopDetail: 80, penalties: 0 },
      hiveTips: { red: { auto: 0, teleop: 1 }, blue: { auto: 1, teleop: 4 } },
    },
    {
      label: 'Q18', phase: 'Qualification', scheduled: '1:56 PM', field: 2, driver: 'isaac', start: 11521,
      red: [32498, 20654], blue: [25984, 30316], redScore: 67, blueScore: 87,
      scoring: { auto: 28, teleop: 59, teleopDetail: 48, penalties: 0 },
      hiveTips: { red: { auto: 0, teleop: 2 }, blue: { auto: 1, teleop: 2 } },
    },
    {
      label: 'Q25', phase: 'Qualification', scheduled: '2:59 PM', field: 1, driver: 'isaac', start: 14329,
      red: [30316, 22347], blue: [18215, 11990], redScore: 106, blueScore: 109,
      scoring: { auto: 13, teleop: 93, teleopDetail: 82, penalties: 0 },
      hiveTips: { red: { auto: 0, teleop: 4 }, blue: { auto: 1, teleop: 3 } },
    },
    {
      label: 'M4', phase: 'Playoff', field: 2, driver: 'sami', start: 19756,
      red: [11990, 30316], blue: [30392, 19589], redScore: 78, blueScore: 48,
      scoring: { auto: 36, teleop: 42, teleopDetail: 32, penalties: 0 },
      hiveTips: { red: { auto: 1, teleop: 1 }, blue: { auto: 1, teleop: 0 } },
    },
    {
      label: 'M7', phase: 'Playoff', field: 1, driver: 'isaac', start: 21313,
      red: [36442, 7935], blue: [11990, 30316], redScore: 143, blueScore: 149,
      scoring: { auto: 56, teleop: 93, teleopDetail: 82, penalties: 0 },
      hiveTips: { red: { auto: 1, teleop: 5 }, blue: { auto: 2, teleop: 4 } },
      context: 'Evergreen Dynamics focused on defending against Sage Robotics. Look for defensive positioning and coordination with Run_Kano.',
    },
    {
      label: 'M10', phase: 'Playoff', field: 1, driver: 'isaac', start: 23377,
      red: [11990, 30316], blue: [36442, 7935], redScore: 75, blueScore: 204,
      scoring: { auto: 28, teleop: 47, teleopDetail: 42, penalties: 0 },
      hiveTips: { red: { auto: 1, teleop: 2 }, blue: { auto: 1, teleop: 8 } },
    },
    {
      label: 'M11', phase: 'Playoff', field: 1, driver: 'isaac', start: 24214,
      red: [11990, 30316], blue: [36442, 7935], redScore: 111, blueScore: 111,
      scoring: { auto: 28, teleop: 83, teleopDetail: 72, penalties: 0 },
      hiveTips: { red: { auto: 1, teleop: 3 }, blue: { auto: 1, teleop: 4 } },
    },
    {
      label: 'M11TB', name: 'M11 Tiebreaker', phase: 'Playoff', field: 1, driver: 'isaac', start: 25634,
      red: [11990, 30316], blue: [36442, 7935], redScore: 137, blueScore: 209,
      scoring: { auto: 31, teleop: 86, teleopDetail: 80, penalties: 20 },
      hiveTips: { red: { auto: 1, teleop: 4 }, blue: { auto: 1, teleop: 8 } },
    },
  ],
};
