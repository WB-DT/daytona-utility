// Boot sequence for the round table page.
(function (RT) {
  'use strict';
  RT.initRoom();
  RT.initTrackerControls();
  RT.initTrackerDialog();
  RT.buildSeats();
  RT.updateLiveLabel();
  RT.initTalkBoard();
  RT.initTalkFilters();
  RT.renderFeed();
  RT.updateSeats(null);
  RT.renderTracker();
  RT.renderAppStats();
  RT.initTeamHub();
  RT.initBotCrew();
  RT.initFixRequests();
  RT.initWorkflows();
  RT.initWatcherInbox();
  RT.startPolling();
})(window.RoundTable);
