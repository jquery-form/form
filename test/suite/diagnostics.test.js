import { assert, describe, it } from "vitest";
import { beforeJQuery35, deprecate, deprecateOldJQuery, log } from "../../src/diagnostics.js";
import { recordDeprecations, resetFixture } from "./helpers.js";

describe("form", function () {
  resetFixture();

  describe("debug logging", function () {
    function logWithDebug(globals) {
      const saved = {};
      Object.keys(globals).forEach(function (name) {
        saved[name] = Object.getOwnPropertyDescriptor(window, name);
        Object.defineProperty(window, name, {
          configurable: true,
          writable: true,
          value: globals[name],
        });
      });
      $.fn.ajaxSubmit.debug = true;

      try {
        $(".missing-form").ajaxSubmit();
      } finally {
        $.fn.ajaxSubmit.debug = false;
        Object.keys(globals).forEach(function (name) {
          if (saved[name]) {
            Object.defineProperty(window, name, saved[name]);
          } else {
            delete window[name];
          }
        });
      }
    }

    it("should write to console.log when debug is enabled", function () {
      const logged = [];

      logWithDebug({ console: { log: (text) => logged.push(text) } });

      assert.strictEqual(logged.length, 1);
    });

    it("should fall back to opera.postError without console.log", function () {
      const posted = [];

      logWithDebug({ console: {}, opera: { postError: (text) => posted.push(text) } });

      assert.strictEqual(posted.length, 1);
    });

    it("should stay silent without any logging target", function () {
      const run = () => logWithDebug({ console: undefined, opera: {} });

      assert.doesNotThrow(run);
    });

    it("should prefix the message and join its parts without a separator", function () {
      const logged = [];
      const consoleLog = console.log;
      console.log = (text) => logged.push(text);
      $.fn.ajaxSubmit.debug = true;

      try {
        log("state = ", "complete", 1);
      } finally {
        $.fn.ajaxSubmit.debug = false;
        console.log = consoleLog;
      }

      assert.deepEqual(logged, ["[jquery.form] state = complete1"]);
    });

    it("should stay silent when debug is disabled", function () {
      const logged = [];
      const log = console.log;
      console.log = (text) => logged.push(text);

      try {
        $(".missing-form").ajaxSubmit();
      } finally {
        console.log = log;
      }

      assert.deepEqual(logged, []);
    });
  });

  describe("option name casing", function () {
    it("should warn once per page, naming dataType, when datatype is passed to ajaxSubmit", function () {
      const $form = $('<form action="ajax/text.html"></form>').appendTo("#main");

      const warnings = recordDeprecations(true, function () {
        $form.ajaxSubmit({ datatype: "json", beforeSubmit: () => false });
        $form.ajaxSubmit({ datatype: "json", beforeSubmit: () => false });
      });

      assert.deepEqual(warnings, ["[jquery.form] `datatype` is ignored; did you mean `dataType`?"]);
    });

    it("should warn once per page, naming the plugin option, when a plugin option is miscased in ajaxForm", function () {
      const $form = $('<form action="ajax/text.html"></form>').appendTo("#main");

      const warnings = recordDeprecations(true, function () {
        $form.ajaxForm({ replacetarget: true });
        $form.ajaxForm({ replacetarget: true });
      });

      assert.deepEqual(warnings, [
        "[jquery.form] `replacetarget` is ignored; did you mean `replaceTarget`?",
      ]);
    });

    it("should stay silent about a miscased option when debug is off", function () {
      const $form = $('<form action="ajax/text.html"></form>').appendTo("#main");

      const warnings = recordDeprecations(false, function () {
        $form.ajaxSubmit({ datatype: "json", beforeSubmit: () => false });
        $form.ajaxForm({ replacetarget: true });
      });

      assert.deepEqual(warnings, []);
    });

    it("should not warn about correctly cased plugin and $.ajax options", function () {
      const $form = $('<form action="ajax/text.html"></form>').appendTo("#main");

      const warnings = recordDeprecations(true, function () {
        $form.ajaxSubmit({
          dataType: "json",
          beforeSubmit: () => false,
          headers: {},
          timeout: 0,
          traditional: false,
          replaceTarget: false,
        });
        $form.ajaxForm({ replaceTarget: false });
      });

      assert.deepEqual(warnings, []);
    });

    it("should not warn about an unknown option that does not match an option name", function () {
      const $form = $('<form action="ajax/text.html"></form>').appendTo("#main");

      const warnings = recordDeprecations(true, function () {
        $form.ajaxSubmit({ dataTypo: "json", beforeSubmit: () => false });
      });

      assert.deepEqual(warnings, []);
    });
  });

  describe("deprecations", function () {
    it("should warn once, naming clearFields, when clearInputs is called twice under debug", function () {
      const $input = $('<input type="text" value="x">');

      const warnings = recordDeprecations(true, function () {
        $input.clearInputs();
        $input.clearInputs();
      });

      assert.strictEqual(warnings.length, 1);
      assert.include(warnings[0], "clearFields");
      assert.include(warnings[0], "removed in 5.0");
    });

    it("should stay silent when clearInputs is called with debug off", function () {
      const $input = $('<input type="text" value="x">');

      const warnings = recordDeprecations(false, () => $input.clearInputs());

      assert.deepEqual(warnings, []);
    });

    it("should warn once, naming prop and attr, when attr2 is called twice under debug", function () {
      const $form = $('<form action="a.html"></form>');

      const warnings = recordDeprecations(true, function () {
        $form.attr2("action");
        $form.attr2("action");
      });

      assert.strictEqual(warnings.length, 1);
      assert.include(warnings[0], ".prop()");
    });

    it("should stay silent when attr2 is called with debug off", function () {
      const $form = $('<form action="a.html"></form>');

      const warnings = recordDeprecations(false, () => $form.attr2("action"));

      assert.deepEqual(warnings, []);
    });

    it("should not warn when clearForm clears its fields", function () {
      const $form = $('<form><input type="text" value="x"></form>');

      const warnings = recordDeprecations(true, () => $form.clearForm());

      assert.isFalse(warnings.some((text) => text.includes("clearInputs")));
    });

    it("should warn once about a jQuery older than 3.5 under debug", function () {
      const warnings = recordDeprecations(true, function () {
        deprecateOldJQuery("3.4.1");
        deprecateOldJQuery("3.4.1");
      });

      assert.strictEqual(warnings.length, 1);
      assert.include(warnings[0], "jQuery 3.4.1");
      assert.include(warnings[0], "3.5");
    });

    it("should not warn about jQuery 3.5 or later", function () {
      const warnings = recordDeprecations(true, () => deprecateOldJQuery("3.5.0"));

      assert.deepEqual(warnings, []);
    });

    it("should stay silent about an old jQuery with debug off", function () {
      const warnings = recordDeprecations(false, () => deprecateOldJQuery("1.7.2"));

      assert.deepEqual(warnings, []);
    });

    it("should tell versions before 3.5 from later ones", function () {
      const versions = ["1.7.2", "2.2.4", "3.4.1", "3.5.0", "3.7.1", "4.0.0"];

      const old = versions.map(beforeJQuery35);

      assert.deepEqual(old, [true, true, true, false, false, false]);
    });

    it("should warn about this page's jQuery on the first ajaxSubmit only when it is older than 3.5", function () {
      const $form = $('<form action="ajax/text.html"></form>').appendTo("#main");

      const warnings = recordDeprecations(true, function () {
        $form.ajaxSubmit({ beforeSubmit: () => false });
        $form.ajaxSubmit({ beforeSubmit: () => false });
        $form.ajaxForm();
      });

      assert.strictEqual(warnings.length, beforeJQuery35($.fn.jquery) ? 1 : 0);
    });

    it("should warn about an old jQuery on ajaxForm under debug", function () {
      const $form = $("<form></form>").appendTo("#main");

      const warnings = recordDeprecations(true, () => $form.ajaxForm());

      assert.strictEqual(warnings.length, beforeJQuery35($.fn.jquery) ? 1 : 0);
    });

    it("should not throw when console.warn is missing", function () {
      const warn = console.warn;

      const warnings = recordDeprecations(true, function () {
        console.warn = undefined;
        deprecate("test-missing-warn", "a message");
        console.warn = warn;
      });

      assert.deepEqual(warnings, []);
    });

    it("should prefix a deprecation warning with the plugin name", function () {
      const warnings = recordDeprecations(true, () => deprecate("test-prefix", "a message"));

      assert.deepEqual(warnings, ["[jquery.form] a message (removed in 5.0)"]);
    });

    describe("when a page replaces $.fieldValue", function () {
      function withReplacedFieldValue(run) {
        const saved = $.fieldValue;
        $.fieldValue = () => "over";

        try {
          return run();
        } finally {
          $.fieldValue = saved;
        }
      }

      function aboutFieldValue(warnings) {
        return warnings.filter((text) => text.includes("$.fieldValue"));
      }

      it("should warn once, naming valHooks, when formToArray serializes under debug, and still use the replacement", function () {
        const $form = $('<form><input name="a" value="1"><input name="b" value="2"></form>');
        let fields;

        const warnings = recordDeprecations(true, function () {
          withReplacedFieldValue(function () {
            fields = $form.formToArray();
          });
        });

        assert.deepEqual(warnings, [
          "[jquery.form] replacing $.fieldValue to change what is serialized is deprecated, " +
            "use jQuery valHooks (removed in 5.0)",
        ]);
        assert.deepEqual(
          fields.map((field) => field.value),
          ["over", "over"]
        );
      });

      it("should stay silent when formToArray serializes with debug off", function () {
        const $form = $('<form><input name="a" value="1"></form>');

        const warnings = recordDeprecations(false, function () {
          withReplacedFieldValue(() => $form.formToArray());
        });

        assert.deepEqual(warnings, []);
      });

      it("should not warn while $.fieldValue is the plugin's own", function () {
        const $form = $('<form action="ajax/text.html"><input name="a" value="1"></form>');
        $form.appendTo("#main");

        const warnings = recordDeprecations(true, function () {
          $form.formToArray();
          $form.formSerialize();
          $form.find("input").fieldSerialize();
          $form.ajaxSubmit({ beforeSubmit: () => false });
        });

        assert.deepEqual(aboutFieldValue(warnings), []);
      });

      it("should warn only once per page across repeated serializations", function () {
        const $form = $('<form action="ajax/text.html"><input name="a" value="1"></form>');
        $form.appendTo("#main");

        const warnings = recordDeprecations(true, function () {
          withReplacedFieldValue(function () {
            $form.formToArray();
            $form.formToArray();
            $form.formSerialize();
            $form.find("input").fieldSerialize();
            $form.ajaxSubmit({ beforeSubmit: () => false });
          });
        });

        assert.strictEqual(aboutFieldValue(warnings).length, 1);
      });

      it("should warn when formSerialize serializes under debug", function () {
        const $form = $('<form><input name="a" value="1"></form>');
        let serialized;

        const warnings = recordDeprecations(true, function () {
          withReplacedFieldValue(function () {
            serialized = $form.formSerialize();
          });
        });

        assert.strictEqual(aboutFieldValue(warnings).length, 1);
        assert.strictEqual(serialized, "a=over");
      });

      it("should warn when fieldSerialize serializes under debug", function () {
        const $input = $('<input name="a" value="1">');
        let serialized;

        const warnings = recordDeprecations(true, function () {
          withReplacedFieldValue(function () {
            serialized = $input.fieldSerialize();
          });
        });

        assert.strictEqual(aboutFieldValue(warnings).length, 1);
        assert.strictEqual(serialized, "a=over");
      });

      it("should warn when ajaxSubmit serializes under debug", function () {
        const $form = $('<form action="ajax/text.html"><input name="a" value="1"></form>');
        $form.appendTo("#main");
        let fields;

        const warnings = recordDeprecations(true, function () {
          withReplacedFieldValue(function () {
            $form.ajaxSubmit({
              beforeSubmit: function (sent) {
                fields = sent;
                return false;
              },
            });
          });
        });

        assert.strictEqual(aboutFieldValue(warnings).length, 1);
        assert.strictEqual(fields[0].value, "over");
      });

      it("should not warn when fieldValue reads through the replacement", function () {
        const $input = $('<input name="a" value="1">');
        let values;

        const warnings = recordDeprecations(true, function () {
          withReplacedFieldValue(function () {
            values = $input.fieldValue();
          });
        });

        assert.deepEqual(warnings, []);
        assert.deepEqual(values, ["over"]);
      });
    });

    describe("on a page whose jQuery is older than 3.5", function () {
      function withJQueryVersion(version, run) {
        const actual = $.fn.jquery;
        $.fn.jquery = version;

        try {
          return run();
        } finally {
          $.fn.jquery = actual;
        }
      }

      it("should warn on the first ajaxSubmit under debug", function () {
        const $form = $('<form action="ajax/text.html"></form>').appendTo("#main");

        const warnings = withJQueryVersion("3.4.1", () =>
          recordDeprecations(true, () => $form.ajaxSubmit({ beforeSubmit: () => false }))
        );

        assert.strictEqual(warnings.length, 1);
        assert.include(warnings[0], "jQuery 3.4.1");
      });

      it("should warn on the first ajaxForm under debug", function () {
        const $form = $("<form></form>").appendTo("#main");

        const warnings = withJQueryVersion("3.4.1", () =>
          recordDeprecations(true, () => $form.ajaxForm())
        );

        assert.strictEqual(warnings.length, 1);
        assert.include(warnings[0], "jQuery 3.4.1");
      });
    });
  });
});
