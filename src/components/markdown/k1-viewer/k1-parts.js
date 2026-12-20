// What each clickable region of the K1 contains.
// Dimensions, masses and frames come from Booster's K1_22dof.urdf and
// K1_22dof_parallel.xml in https://github.com/BoosterRobotics/booster_assets

export const SIDE_WORD = { L: 'Left', R: 'Right' }

function sided(S) {
  const s = S === 'L' ? 1 : -1
  const out = S === 'L' ? 'left' : 'right'
  const files = (names) => names.map((f) => SIDE_WORD[S] + '_' + f)
  return [
    {
      id: S + '-arm',
      name: 'Arm',
      side: S,
      files: files(['Arm_1', 'Arm_2', 'Arm_3', 'Arm_4']),
      joints: [S + 'ShP', S + 'ShR', S + 'ElP', S + 'ElY'],
      mass: '1.58 kg',
      view: { dth: s * 0.95, ph: 1.32, r: 1.0 },
      lede: 'Four 14 N·m actuators run from the shoulder to the elbow. At up to 33.5 rad/s they are the fastest joints on the robot.',
      inside: [
        'Shoulder pitch sits in the black block at the top corner of the torso and swings the whole arm forward and back.',
        'Shoulder roll, 6.8 cm further out, lifts the arm out to the side. Its link is the lightest on the robot at 90 g.',
        'Elbow pitch, 4.4 cm on, twists the forearm assembly about the upper arm’s long axis. Its 0.8 kg housing is the heaviest part of the arm.',
        'Elbow yaw, 12.15 cm further down, is the hinge that bends the elbow.',
        'The forearm ends in a rounded hand with no actuators, about 23 cm past the elbow hinge.',
      ],
      note: 'Angles are measured from the model’s zero pose, with the arms straight out to the sides, so a hanging arm reads about ±79° of shoulder roll.',
    },
    {
      id: S + '-hip',
      name: 'Hip & thigh',
      side: S,
      files: files(['Hip_Pitch', 'Hip_Roll', 'Hip_Yaw']),
      joints: [S + 'HipP', S + 'HipR', S + 'HipY'],
      mass: '2.47 kg',
      view: { dth: s * 0.6, ph: 1.4, r: 0.8 },
      lede: 'Three hip actuators in series: pitch, then roll, then yaw. Unlike many humanoids, their axes don’t meet at a single point.',
      inside: [
        'Hip pitch (68 N·m) mounts to the trunk 7.7 cm below its origin and 9.6 cm out from the centre line.',
        'Hip roll (43 N·m) sits 2.6 cm below the pitch axis. Its range is lopsided: 88° outward but only 21° inward.',
        'Hip yaw (38.3 N·m) is 4.85 cm below roll and 1.2 cm forward of it. The thigh is its output link: at 1.65 kg, the heaviest part of any limb.',
        'The knee axis is 11.7 cm below hip yaw, so it is 19.15 cm from hip pitch to knee.',
      ],
    },
    {
      id: S + '-leg',
      name: 'Shin & ankle',
      side: S,
      files: files(['Shank', 'Ankle_Cross']),
      joints: [S + 'Knee', S + 'AnkP', S + 'AnkR'],
      mass: '1.54 kg',
      view: { dth: s * 1.75, ph: 1.4, r: 0.78 },
      linkage: true,
      xray: SIDE_WORD[S] + '_Shank',
      lede: 'Holds the robot’s strongest joint and a parallel ankle: two motors inside the shin push rods down to the heel.',
      inside: [
        'Knee pitch: 112 N·m peak, from 0° to 133°. The shin is 24.5 cm from knee to ankle.',
        `Ankle motor A sits 8.2 cm below the knee on the ${out} side; ankle motor B sits 14.0 cm below it on the inner side.`,
        'Each motor turns a 4.1 cm crank. Rods 15.8 cm and 8.2 cm long run from the cranks to ball joints on the heel, 2.9 cm behind the ankle axis and 2.4 cm either side of it.',
        'Turning both motors the same way pitches the foot; turning them opposite ways rolls it. The ankle pitch and roll below are what the pair produce together, with each drive rated at 38.3 N·m.',
        'The orange cross between shin and foot is the 39 g universal joint that lets the foot pitch and roll about one point.',
      ],
      note: 'The motors and rods are shown at their positions in Booster’s parallel-ankle model and move with the foot.',
      callouts: [
        {
          link: S + 'Knee',
          p: [-0.00148, s * 0.0242, -0.0816],
          label: 'Ankle motor A',
        },
        {
          link: S + 'Knee',
          p: [-0.00968, -s * 0.0238, -0.1401],
          label: 'Ankle motor B',
        },
        {
          link: S + 'AnkR',
          p: [-0.029, 0, 0.0175],
          label: 'Rod ball joints on the heel',
        },
      ],
    },
    {
      id: S + '-foot',
      name: 'Foot',
      side: S,
      files: files(['Foot']),
      joints: [S + 'AnkP', S + 'AnkR'],
      mass: '0.49 kg',
      view: { dth: s * 0.75, ph: 0.98, r: 0.55 },
      linkage: true,
      lede: 'A rigid sole 18.5 cm long and 8 cm wide, with the ankle axis 3.8 cm above the floor.',
      inside: [
        'The ankle axis sits 6.6 cm from the heel and 11.9 cm from the toe, so most of the sole is ahead of the ankle.',
        'The foot has no motors of its own. It is moved by the two linkage rods from the shin, which meet it at ball joints on the heel, 1.75 cm above the ankle axis.',
        'Ankle roll is limited to ±20° and ankle pitch to between −50° and 20°.',
      ],
      callouts: [
        { link: S + 'AnkR', p: [-0.029, 0, 0.0175], label: 'Rod ball joints' },
        { link: S + 'AnkR', p: [0, 0, 0], label: 'Ankle axis' },
      ],
    },
  ]
}

export const PARTS = [
  {
    id: 'head',
    name: 'Head',
    files: ['Head_1', 'Head_2'],
    joints: ['headYaw', 'headPitch'],
    mass: '1.0 kg',
    view: { dth: 0.4, ph: 1.42, r: 0.52 },
    lede: 'A two-joint neck carries the head, which holds the stereo depth camera behind its glass face.',
    inside: [
      'Stereo depth camera behind the face. NUbots uses one of its RGB streams, which BoosterOS publishes over DDS.',
      'Booster’s manual lists the microphone array in the head too.',
      'Booster’s model places the stereo camera’s RGB frame 6.0 cm forward of and 9.3 cm above the neck pitch axis, 3.5 cm left of centre.',
      'It also defines a second camera frame, labelled RealSense, 5.4 cm forward, 10.2 cm up and 1.2 cm right of centre, tilted about 15° relative to the stereo frame.',
      'Neck yaw turns at the top of the trunk, 21.5 cm above the trunk origin. Neck pitch sits 3.3 cm above it and nods the 0.7 kg head shell.',
    ],
    callouts: [
      {
        link: 'headPitch',
        p: [0.060138, 0.0351, 0.092774],
        label: 'Stereo camera RGB frame',
      },
      {
        link: 'headPitch',
        p: [0.053617, -0.0115, 0.10231],
        label: 'RealSense frame',
      },
    ],
  },
  {
    id: 'torso',
    name: 'Torso',
    files: ['Trunk'],
    joints: [],
    mass: '6.5 kg',
    view: { dth: 0.45, ph: 1.36, r: 1.0 },
    lede: 'The trunk is the root of the robot: the neck, both shoulders and both hips mount to it, and it carries a third of the robot’s weight.',
    inside: [
      'Booster’s simulation model puts the 9-axis IMU at the trunk origin, 7.7 cm above the hip pitch axes.',
      'The trunk’s centre of mass is 6.6 cm above that origin.',
      'Mounting points: shoulder pitch axes 18.45 cm above the origin and 15.4 cm apart; hip pitch axes 7.7 cm below it and 19.2 cm apart; neck yaw 21.5 cm above.',
      'Booster’s manual lists the controller board, speaker and battery as installed in the torso. On NUbots’ robots the computer is an NVIDIA Jetson Orin NX.',
    ],
    callouts: [
      { link: 'trunk', p: [0, 0, 0], label: 'IMU (model origin)' },
      { link: 'trunk', p: [-0.0043, -0.0007, 0.0657], label: 'Centre of mass' },
    ],
  },
  ...sided('L'),
  ...sided('R'),
]

export const ORDER = [
  'head',
  'torso',
  'L-arm',
  'L-hip',
  'L-leg',
  'L-foot',
  'R-arm',
  'R-hip',
  'R-leg',
  'R-foot',
]

export const CHIPS = [
  ['head', 'Head'],
  ['torso', 'Torso'],
  ['L-arm', 'Arm'],
  ['L-hip', 'Hip'],
  ['L-leg', 'Shin & ankle'],
  ['L-foot', 'Foot'],
]
