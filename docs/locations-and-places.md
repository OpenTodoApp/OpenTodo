---
title: Locations
summary: Give a task a location by address, coordinates, a point on the map or your current position, keep the locations you use often on a map of their own, and turn the OpenStreetMap maps off if you like.
audience: user
section: Guides
specs: [task-management, task-locations]
screens: [locations, features/locations]
order: 44
---
# Locations

<picture><source srcset="images/locations-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/locations-light.webp" alt="The Location editor of a task: its coordinates with Open in maps and Save for reuse, the search field for saved locations and coordinates, and Use my location."></picture>

A task can say where it happens: the post office, a client's address, the parcel locker. The location shows on the task panel's **Where** line, with a small map and **Open in maps**.

## Set a location

Open a task and choose its location on the **Where** line, or **Add → Location**. In the field you can:

- type any name, such as *Garage* or *Mum's*, and choose **Use “Garage”** (Enter does this). It is kept even when it is not an address and the map search finds nothing, with no pin;
- type an address and pick a result, nearest first (when maps are on);
- type coordinates such as `45.4642, 9.19` and choose **Use 45.4642, 9.19**;
- pick one of your saved locations.

**Use my location** asks the browser for your position. **Pick on the map** lets you click a point. With maps on, both fill in the nearest address. **Clear** removes the location. Every change is one edit that **Undo** takes back, and it works offline except the address search.

**Open in maps** opens your phone's maps app, or the position on openstreetmap.org on a computer. To use another app on this device, pick it under **Settings → Features → Maps → Open in maps**: OpenStreetMap, Google Maps, Apple Maps, or **Custom** with a link of your own that holds `{lat}` and `{lon}`, such as `https://yandex.com/maps/?pt={lon},{lat}&z=16`.

A task with a point on the map can also remind you when you arrive there or leave: see [Location reminders](location-reminders.md). They fire in the Android app.

## Saved locations

**Save for reuse** keeps a task's location under a name such as *Office*. A task linked to a saved location follows it: rename the location or move its pin, and every linked task shows the change. Delete it, and the tasks keep the address they had.

**Locations**, in the sidebar's **More** group, lists your saved locations. In **New location**, pick a result under **Address** to fill in its coordinates too. A location's menu edits its name, address and coordinates, reorders or deletes it. Saved locations are yours alone; they are never shared.

Your [Home Assistant zones](home-assistant.md#zones) can be saved locations too. Home Assistant keeps them: they follow its changes, and their menu only reorders them.

On a computer with maps on, a map sits beside the list:

- **Select** a location to see it on the map, or click a pin to find it in the list.
- **Click the map**, with nothing selected, to add a location there with its nearest address.
- **Drag** the selected pin to move it; linked tasks and their reminders follow.
- A **circle** is the radius of a [location reminder](location-reminders.md) on an open task.

The open-task count opens the location's tasks; a task added there gets that location. On a phone, in a narrow window or offline, the page is the list, and a location opens its tasks.

## Maps and privacy

Maps use OpenStreetMap data. Tiles and address searches come from the provider your server uses (OpenFreeMap and Photon by default, or Geoapify) through your server, so the provider sees your server, the area shown and what you type into the search, never your account, your tasks or your own address.

To turn maps off on all your devices, switch off **Settings → Features → Maps**. Locations keep working with coordinates and **Open in maps**. The server owner can turn maps off for everyone; see [Maps](self-hosting/maps.md).

With [end-to-end encryption](e2ee.md), locations and saved locations are encrypted like task titles. A device that is locked shows *Encrypted* and no map.
