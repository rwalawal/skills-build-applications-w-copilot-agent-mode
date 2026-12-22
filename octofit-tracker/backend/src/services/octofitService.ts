import { Activity, Team, User, Workout } from '../models/index.js';
import mongoose from 'mongoose';

function badRequest(message: string): never {
  throw Object.assign(new Error(message), { status: 400 });
}

function notFound(message: string): never {
  throw Object.assign(new Error(message), { status: 404 });
}

function isObjectId(value: unknown): value is string {
  return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') badRequest('Activity details are required');
  const { userId, teamId, type, minutes } = input as Record<string, unknown>;

  if (!isObjectId(userId)) badRequest('A valid userId is required');
  if (!isObjectId(teamId)) badRequest('A valid teamId is required');
  if (typeof type !== 'string' || !type.trim()) badRequest('A valid activity type is required');
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    badRequest('Minutes must be a positive number');
  }

  const [user, team] = await Promise.all([
    User.findById(userId).lean(),
    Team.findById(teamId).lean(),
  ]);
  if (!user) notFound('User not found');
  if (!team) notFound('Team not found');

  const activity = await Activity.create({
    user: user._id,
    team: team._id,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
  return activity.toObject();
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object') badRequest('Team details are required');
  const { name, mascot, members = [] } = input as Record<string, unknown>;

  if (typeof name !== 'string' || !name.trim()) badRequest('Team name is required');
  if (typeof mascot !== 'string' || !mascot.trim()) badRequest('Team mascot is required');
  if (!Array.isArray(members)) badRequest('Team members must be an array');
  if (members.some((member) => !isObjectId(member))) badRequest('Every team member must be a valid userId');

  const memberIds = members as string[];
  if (memberIds.length > 0) {
    const memberCount = await User.countDocuments({ _id: { $in: memberIds } });
    if (memberCount !== memberIds.length) notFound('One or more team members were not found');
  }

  const team = await Team.create({
    name: name.trim(),
    mascot: mascot.trim(),
    members: memberIds,
  });
  if (memberIds.length > 0) {
    await User.updateMany({ _id: { $in: memberIds } }, { $set: { team: team._id } });
  }
  return team.toObject();
}

export async function getLeaderboard() {
  const activities = await Activity.find().populate('team', 'name').lean();
  const totals = new Map<string, { teamName: string; totalPoints: number }>();

  for (const activity of activities) {
    const team = activity.team as unknown as { _id: mongoose.Types.ObjectId; name: string } | null;
    if (!team) continue;
    const key = team._id.toString();
    const current = totals.get(key) ?? { teamName: team.name, totalPoints: 0 };
    current.totalPoints += activity.points;
    totals.set(key, current);
  }

  return [...totals.values()]
    .sort((left, right) => right.totalPoints - left.totalPoints || left.teamName.localeCompare(right.teamName))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const normalizedEmail = decodeURIComponent(userEmail).trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).lean();
  if (!user) notFound('User not found');

  const recentActivities = await Activity.find({ user: user._id }).sort({ occurredAt: -1 }).limit(5).lean();
  const workoutList = await Workout.find().lean();
  if (workoutList.length === 0) return [];

  const recentTypes = [...new Set(recentActivities.map((activity) => activity.type.toLowerCase()))];
  const goal = user.fitnessGoal.toLowerCase();
  const preferredFocus = workoutList.find((workout) => workout.focus.toLowerCase() === goal)
    ? goal
    : recentTypes.find((activityType) => workoutList.some((workout) => workout.focus.toLowerCase() === activityType))
      ?? goal;

  const focusWorkout = workoutList.find((workout) => workout.focus.toLowerCase() === preferredFocus);
  const selected = focusWorkout ?? workoutList[0];
  const reason = recentTypes.includes(selected.focus.toLowerCase())
    ? `Recent ${recentTypes[0]} activity matches your ${selected.focus} workout focus.`
    : `Your ${goal} goal is matched by this ${selected.focus} workout for recent activity.`;

  return [{ ...selected, reason }];
}

export { User };
