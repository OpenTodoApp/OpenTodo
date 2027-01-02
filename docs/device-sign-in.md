---
title: Sign in a device with a code
summary: "Sign in a smart display or another device without a keyboard: compare a code on your phone, choose what the device may do, and sign it out again."
audience: user
section: Guides
specs: [account-access]
screens: []
order: 112
---
# Sign in a device with a code

<picture><source srcset="images/device-sign-in-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/device-sign-in-light.webp" alt="The confirmation Sign in a device: the code in large type with the question whether the device shows it, the device's name, what it may do, and the buttons Cancel and Approve."></picture>

A smart display or another device without a keyboard shows a QR code and a short code instead of asking for your password.

1. Scan the QR code with your phone, or open the address the device shows and type the code. Sign in if OpenTodo asks you to.
2. Compare the code on your phone with the one on the device. Go on only if they are the same and it is you who is signing the device in: whoever holds a device you approve gets into your account.
3. Check what the device may do. You can let it only see your tasks instead of changing them, and limit it to some of your workspaces.
4. Select **Approve**. If you signed in more than ten minutes ago, OpenTodo first asks for your password, a code or your single sign-on. The device is signed in a few seconds later.

The code works for ten minutes. **Cancel** refuses the device.

## See and sign out your devices

**Settings → Account → Security** lists your devices in the **Session** card, with what each one may do and when it was last used. **Sign out** in a device's menu ends its access at once. Changing your password and **Sign out everywhere** end it too.

## If something does not work

- **"No sign-in is waiting for this code"**: the code is mistyped, older than ten minutes or already answered. Start again on the device.
- **Only Cancel is offered**: the device asks for a workspace you are not in. Sign in with the account that has it, or change the workspace on the device.
- **The device shows nothing useful**: your account is [end-to-end encrypted](e2ee.md), and a device signed in this way cannot read the content.
- **The link does not open on your phone**: the server's owner has to [set its public address](self-hosting/README.md).
