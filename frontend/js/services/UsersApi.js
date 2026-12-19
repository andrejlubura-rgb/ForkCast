/*
 * ForkCast users API wrapper (App.services.users).
 */
(function (window) {
    'use strict';

    var App = window.App = window.App || {};
    App.services = App.services || {};

    App.services.users = {
        // GET /users: all users.
        list: function (params) {
            return App.api.get('/users', params);
        },
        // GET /users/{id}: one user.
        get: function (id) {
            return App.api.get('/users/' + encodeURIComponent(id));
        },
        // POST /users: creates a user.
        create: function (data) {
            return App.api.post('/users', data);
        },
        // PUT /users/{id}: updates a user.
        update: function (id, data) {
            return App.api.put('/users/' + encodeURIComponent(id), data);
        },
        // DELETE /users/{id}: deletes a user.
        remove: function (id) {
            return App.api.del('/users/' + encodeURIComponent(id));
        }
    };
})(window);
