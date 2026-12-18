// The game deployment opts in separately from feature flags. Never enable
// fixtures, debug routes or the alternate voice provider through this gate.
export const multiplayerRuntime = env => env?.ENVIRONMENT === "staging" ||
  env?.ENVIRONMENT === "production" && env.MULTIPLAYER_RELEASE === "partitioned-v1" &&
    !env.CROWD_RUN && !env.CROWD_CONTROLLER && !env.CROWD_GRANT;
