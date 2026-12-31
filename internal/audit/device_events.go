package audit

import "strconv"

// The events of a signed-in device (device-sign-in D10) are those of the app,
// under the client id of device sign-in, with the device's cleaned name: after
// a wrong approval that is what an owner wants to know. Never a code or token.

// MCPOAuthDeviceGranted records a person approving a device: its scope, its
// name and how many workspaces it was limited to (0 for all of them).
func MCPOAuthDeviceGranted(userID, clientID, scope, device string, workspaces int) Event {
	return ev(MCPOAuthGrantedName, Success, userID, "", "oauth_client_id", clientID, "token_scope", scope,
		"device_name", device, "workspace_count", strconv.Itoa(workspaces))
}

// MCPOAuthDeviceRevoked records a device's grant ended in Settings or by the device.
func MCPOAuthDeviceRevoked(userID, clientID, device string) Event {
	return ev(MCPOAuthRevokedName, Success, userID, "", "oauth_client_id", clientID, "device_name", device)
}

// MCPOAuthDeviceRefreshReused records a device's grant revoked because a
// refresh token it had already rotated was presented again.
func MCPOAuthDeviceRefreshReused(userID, clientID, device string) Event {
	return ev(MCPOAuthRefreshReusedName, Failure, userID, "", "oauth_client_id", clientID, "device_name", device)
}
