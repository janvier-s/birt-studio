/** Why a connection to a database failed, as the daemon tells it */
export type ConnectionProblem = 'INCOMPLETE' | 'NO_DRIVER' | 'BAD_ADDRESS' | 'LOGIN' | 'NO_DATABASE' | 'UNREACHABLE' | 'TIMEOUT' | 'CALCULATED' | 'FAILED';
