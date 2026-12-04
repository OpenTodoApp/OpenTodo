## REMOVED Requirements

### Requirement: Year view
**Reason**: The Year drew twelve months of density dots and no task: it answered nothing that Month with six months shown, Quarter and Plan do not, and every calendar range is one more place to learn (fewer-destinations D6).
**Migration**: `/year` and `/year/<date>` open Month on the same date; a device whose last calendar range was Year opens Month; `g y` and the Year keys are removed from the registry. Nothing was stored for the Year, so no data is lost.

### Requirement: Density per day
**Reason**: The Year is removed (fewer-destinations D6); the density marks stay in Quarter.
**Migration**: None; the density was computed on the device and never stored.

### Requirement: Navigating from the year
**Reason**: The Year is removed (fewer-destinations D6); Quarter opens a month or a day the same way.
**Migration**: `/year` opens Month.

### Requirement: Year on narrow screens
**Reason**: The Year is removed (fewer-destinations D6).
**Migration**: None.

### Requirement: Year view performance
**Reason**: The Year is removed (fewer-destinations D6); the shared density code keeps its tests through Quarter.
**Migration**: None.
