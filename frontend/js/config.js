/*
 * ForkCast configuration.
 * Defines the single global App object shared by all plain scripts.
 */
(function (window) {
    'use strict';

    var App = window.App = window.App || {};

    // Base URL of the backend API, relative to frontend/index.html.
    App.config = {
        apiBase: '../backend'
    };

    // Namespaces filled by the service wrappers and the page controllers.
    App.services = App.services || {};
    App.pages = App.pages || {};
})(window);
