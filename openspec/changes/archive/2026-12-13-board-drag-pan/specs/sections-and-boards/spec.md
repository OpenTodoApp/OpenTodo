## MODIFIED Requirements

### Requirement: Board scrolling and phone layout
The board SHALL be the content column's own scroller: columns fill the available height and each column scrolls alone, the page does not. Below 640 px columns SHALL be 88 % of the screen width with snapping and a dot pager, and the current column's name SHALL be in the page bar. With a mouse, pressing the main button on a board's empty background (not a card, a column's heading, a folded column or a control) and moving it SHALL pan the board, on a project's board and a saved view's board: the row of columns sideways and the column under the press up and down, with a closed-hand pointer and no text selected while it pans. A press that moves less than a few pixels SHALL stay a click, and the click that ends a pan SHALL do nothing else. Dragging a card or a column's heading, touch, pens and a press with a modifier key SHALL behave as before. Presentation only: nothing is written.

#### Scenario: Page keeps still while a column scrolls
- **WHEN** the user scrolls a column that holds more cards than fit the screen height
- **THEN** only that column moves; the page, the header and the other columns stay in place

#### Scenario: Current column named on a phone
- **WHEN** the user swipes to the second column of a board on a 390 px screen
- **THEN** the column snaps into place at 88 % of the screen width, the page bar shows that column's name and the second pager dot is current

#### Scenario: Drag the background to pan
- **WHEN** the user presses the mouse on the empty space below the cards of a board's second column and drags it to the left and up
- **THEN** the board scrolls toward its later columns and that column's cards scroll down, and releasing the mouse opens nothing

#### Scenario: A card keeps its drag
- **WHEN** the user presses the mouse on a card of a board and drags it
- **THEN** the card is dragged as before and the board does not pan
