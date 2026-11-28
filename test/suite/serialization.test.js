import { assert, describe, it } from "vitest";
import {
  resetFixture,
  arrayCount,
  arrayValue,
  selectFiles,
  buildForm,
  countParsedHTML,
} from "./helpers.js";

describe("form", function () {
  resetFixture();

  describe("form fixture", function () {
    it("should expose the action and method attributes of form1", function () {
      const $form = $("#form1");

      const action = $form.attr("action");
      const method = $form.attr("method");

      assert.strictEqual(action, "ajax/text.html", 'form "action"');
      assert.strictEqual(method, "get", 'form "method"');
    });
  });

  describe("formToArray", function () {
    // Concrete CMS passes formToArray(true) straight to $.ajax as data.
    it("should give $.param only names and values when its result is used as $.ajax data", function () {
      const $form = $(
        '<form><input name="title" value="a-b" required><select name="kind"><option selected>x</option></select>' +
          '<input type="checkbox" name="flag" value="on" checked></form>',
      ).appendTo("#main");

      const data = $form.formToArray(true);

      assert.strictEqual($.param(data), "title=a-b&kind=x&flag=on");
    });

    it("should include controls associated by the form attribute", function () {
      const $form = $('<form id="external-owner"><input name="inside" value="1"></form>');
      $form.appendTo("#main");
      $('<input name="outside" form="external-owner" value="2">').appendTo("#main");

      const data = $form.formToArray();

      assert.deepEqual(
        data.map((field) => field.name),
        ["inside", "outside"],
      );
    });

    it("should skip image inputs that were not clicked", function () {
      const $form = $(
        '<form><input type="image" name="first" value="a"><input type="image" name="second" value="b"></form>',
      ).appendTo("#main");
      const form = $form[0];
      form.clk = $form.find('[name="second"]')[0];
      form.clk_x = 3;
      form.clk_y = 4;

      const data = $form.formToArray();

      assert.deepEqual(
        data.map((field) => [field.name, field.value]),
        [
          ["second.x", 3],
          ["second.y", 4],
        ],
      );
    });

    it("should collect multi-value controls into the elements list", function () {
      const $form = $(
        '<form><select name="many" multiple><option selected>a</option><option selected>b</option></select></form>',
      ).appendTo("#main");
      const elements = [];

      const data = $form.formToArray(false, elements);

      assert.deepEqual(
        data.map((field) => field.value),
        ["a", "b"],
      );
      assert.deepEqual(elements, [$form.find("select")[0]]);
    });

    it("should report an empty file input without an elements list", function () {
      const $form = $('<form><input type="file" name="upload"></form>').appendTo("#main");

      const data = $form.formToArray();

      assert.deepEqual(data, [{ name: "upload", value: "", type: "file" }]);
    });

    it("should return one entry per selected option of a multi-select", function () {
      const $form = $("#form1");

      const a = $form.formToArray();

      assert.strictEqual(a.constructor, Array, "type check");
      assert.strictEqual(a.length, 13, "array length");
      assert.strictEqual(arrayCount(a, "Multiple"), 3, "multi-select");
    });

    it('should read fields named "action" and "method" as plain inputs', function () {
      const $form = $("#form1");

      const a = $form.formToArray();

      assert.strictEqual(a.constructor, Array, "type check");
      assert.strictEqual(arrayValue(a, "action"), "1", "input name=action");
      assert.strictEqual(arrayValue(a, "method"), "2", "input name=method");
    });

    it("should return fields in document order", function () {
      const $form = $("#form2");
      const testData = ["a", "b", "c", "d", "e", "f"];

      const formData = $form.formToArray();

      for (let i = 0; i < 6; i++) {
        assert.strictEqual(formData[i].name, testData[i], "match value at index=" + i);
      }
    });

    it("should promote option text when an option has no value attribute", function () {
      const $form = $("#form6");
      const expected = [
        { name: "A", value: "" },
        { name: "B", value: "MISSING_ATTR" },
        { name: "C", value: "" },
        { name: "C", value: "MISSING_ATTR" },
      ];

      const a = $form.formToArray();

      for (let i = 0; i < a.length; i++) {
        assert.strictEqual(
          a[i].name,
          expected[i].name,
          "Name: " + a[i].name + " = " + expected[i].name,
        );
        assert.strictEqual(
          a[i].value,
          expected[i].value,
          "Value: " + a[i].value + " = " + expected[i].value,
        );
      }
    });

    it("should include fields outside the form that use the form attribute", function () {
      const $form = $("#form10");

      const formData = $form.formToArray();

      assert.strictEqual(formData.length, 2, 'There are two "successful" elements of the form');
    });

    it("should return an empty array for an empty selection", function () {
      const $form = $(".missing-form");

      const formData = $form.formToArray();

      assert.deepEqual(formData, []);
    });

    it("should filter controls before collecting their values", function () {
      const $form = $('<form><input name="keep" value="yes"><input name="drop" value="no"></form>');
      const elements = [];

      const formData = $form.formToArray(false, elements, function (element) {
        return element.name === "keep" ? element : null;
      });

      assert.deepEqual(formData, [{ name: "keep", value: "yes", type: "text", required: false }]);
      assert.deepEqual(elements, [$form[0].elements[0]]);
    });

    it("should send only the coordinates of the clicked image, not its value", function () {
      const $form = $('<form><input type="image" name="map" value="go"></form>').appendTo("#main");
      const image = $form.find("input")[0];
      $form[0].clk = image;
      $form[0].clk_x = 12;
      $form[0].clk_y = 34;

      const formData = $form.formToArray();

      assert.deepEqual(formData, [
        { name: "map.x", value: 12 },
        { name: "map.y", value: 34 },
      ]);
    });

    it("should send the clicked image's fields at its place in tree order", function () {
      const $form = $(
        '<form><input type="hidden" name="token" value="abc"><input type="image" name="map" value="go"><input name="after" value="z"></form>',
      ).appendTo("#main");
      const image = $form.find('[type="image"]')[0];
      $form[0].clk = image;
      $form[0].clk_x = 5;
      $form[0].clk_y = 8;

      const formData = $form.formToArray();

      assert.deepEqual(formData, [
        { name: "token", value: "abc", type: "hidden", required: false },
        { name: "map.x", value: 5 },
        { name: "map.y", value: 8 },
        { name: "after", value: "z", type: "text", required: false },
      ]);
    });

    it("should ignore the first argument, which was the semantic flag before 5.0", function () {
      $('<input name="out" value="o" form="ser-ignored">').appendTo("#main");
      const $form = $('<form id="ser-ignored"><input name="a" value="1"></form>').appendTo("#main");
      const elements = [];

      const names = $form.formToArray(true, elements).map((field) => field.name);

      assert.deepEqual(names, ["out", "a"]);
      assert.strictEqual(elements.length, 2);
    });

    it("should represent an empty file input as an empty file value", function () {
      const $form = $('<form><input type="file" name="upload"></form>');
      const elements = [];

      const formData = $form.formToArray(false, elements);

      assert.deepEqual(formData, [{ name: "upload", value: "", type: "file" }]);
      assert.deepEqual(elements, [$form[0].elements[0]]);
    });

    it("should match form attributes to an id that contains selector syntax", function () {
      const id = 'owner"],[name=password';
      const $form = $('<form><input name="inside" value="1"></form>').attr("id", id);
      $form.appendTo("#main");
      $('<input name="password" value="secret">').appendTo("#main");
      $('<input name="outside" value="2">').attr("form", id).appendTo("#main");

      const names = $form.formToArray().map((field) => field.name);

      assert.deepEqual(names, ["inside", "outside"]);
    });

    it("should not parse a form id as HTML", async function () {
      window.formIdPayload = 0;
      const $form = $('<form><input name="a" value="1"></form>')
        .attr("id", 'x"]<img src=x onerror="window.formIdPayload=1">')
        .appendTo("#main");

      let formData;
      const parsed = await countParsedHTML(async () => {
        formData = $form.formToArray();
        await new Promise((resolve) => setTimeout(resolve, 50));
      }, "window.formIdPayload");

      assert.strictEqual(parsed.error, undefined);
      assert.strictEqual(parsed.count, 0);
      assert.deepEqual(formData.length, 1);
      assert.strictEqual(window.formIdPayload, 0);
    });

    it("should collect every control when one is named elements", function () {
      const $form = $('<form><input name="a" value="1"><input name="elements" value="2"></form>');

      const names = $form.formToArray().map((field) => field.name);

      assert.deepEqual(names, ["a", "elements"]);
    });

    it("should collect the controls of a fieldset", function () {
      const $fieldset = $('<fieldset><input name="a" value="1"></fieldset>');

      const formData = $fieldset.formToArray();

      assert.deepEqual(formData, [{ name: "a", value: "1", type: "text", required: false }]);
    });

    describe("selection and subject", function () {
      it("should leave elements untouched and not call filtering when the selection is empty", function () {
        const elements = ["kept"];
        let calls = 0;

        const formData = $(".missing-form").formToArray(false, elements, function (element) {
          calls++;
          return element;
        });

        assert.deepEqual(formData, []);
        assert.deepEqual(elements, ["kept"]);
        assert.strictEqual(calls, 0);
      });

      it("should keep the controls of a nested form when a container is serialized", function () {
        const $div = $(
          '<div><input name="loose" value="1"><form><input name="inner" value="2"></form></div>',
        ).appendTo("#main");

        const names = $div.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["loose", "inner"]);
      });

      it("should not add controls that name another form or the container when a container is serialized", function () {
        const $div = $('<div id="ser-container"><input name="a" value="1"></div>').appendTo(
          "#main",
        );
        $('<input name="elsewhere" value="2" form="another-form">').appendTo("#main");
        $('<input name="named" value="3" form="ser-container">').appendTo("#main");

        const names = $div.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should serialize only the first form when the selection holds several forms", function () {
        const $forms = $(
          '<form><input name="first" value="1"></form><form><input name="second" value="2"></form>',
        );

        const names = $forms.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["first"]);
      });

      it("should return a new plain array on every call", function () {
        const $form = $('<form><input name="a" value="1"></form>');

        const first = $form.formToArray();
        const second = $form.formToArray();

        assert.isTrue(Array.isArray(first));
        assert.isUndefined(first.jquery);
        assert.notStrictEqual(first, second);
        assert.deepEqual(first, second);
      });

      it("should collect a detached form in document order", function () {
        const $form = $(
          '<form><div><input name="a" value="1"></div><input name="b" value="2"></form>',
        );

        const formData = $form.formToArray();

        assert.deepEqual(formData, [
          { name: "a", value: "1", type: "text", required: false },
          { name: "b", value: "2", type: "text", required: false },
        ]);
      });

      it("should collect named submittable descendants of a div in document order", function () {
        const $div = $(
          '<div><input name="a" value="1"><span><select name="s"><option value="x" selected>x</option></select></span><a name="link">x</a><textarea name="t">z</textarea></div>',
        );

        const pairs = $div.formToArray().map((field) => [field.name, field.value]);

        assert.deepEqual(pairs, [
          ["a", "1"],
          ["s", "x"],
          ["t", "z"],
        ]);
      });

      it("should collect the controls of a form in a shadow root in tree order", function () {
        const host = $("<div></div>").appendTo("#main")[0];
        const root = host.attachShadow({ mode: "open" });
        root.innerHTML =
          '<input name="out" value="o" form="ser-shadow"><form id="ser-shadow"><input name="a" value="1"></form>';

        const names = $(root.querySelector("form"))
          .formToArray()
          .map((field) => field.name);

        assert.deepEqual(names, ["out", "a"]);
      });

      it("should collect fieldset descendants", function () {
        const $fieldset = $(
          '<fieldset><div><input name="a" value="1"></div><input name="b" value="2"></fieldset>',
        );

        const formData = $fieldset.formToArray();

        assert.deepEqual(formData, [
          { name: "a", value: "1", type: "text", required: false },
          { name: "b", value: "2", type: "text", required: false },
        ]);
      });

      it("should return an empty array when the subject is a single control", function () {
        const $controls = [
          $('<input name="a" value="1">'),
          $('<textarea name="t">x</textarea>'),
          $('<select name="s"><option value="o" selected>o</option></select>'),
        ];

        const results = $controls.map(($control) => $control.formToArray());

        assert.deepEqual(results, [[], [], []]);
      });

      it("should serialize the controls of every form when the subject is the document", function () {
        $('<form><input name="ser-doc-first" value="1"></form>').appendTo("#main");
        $('<form><input name="ser-doc-second" value="2"></form>').appendTo("#main");

        const names = $(document)
          .formToArray()
          .map((field) => field.name);

        const first = names.indexOf("ser-doc-first");
        const second = names.indexOf("ser-doc-second");
        assert.isAbove(first, -1);
        assert.isAbove(second, first);
      });

      it("should throw a TypeError when the subject is a text node or the window", function () {
        const $text = $(document.createTextNode("text"));
        const $window = $(window);

        const serializeText = () => $text.formToArray();
        const serializeWindow = () => $window.formToArray();

        assert.throws(serializeText, TypeError);
        assert.throws(serializeWindow, TypeError);
      });

      it("should serialize a plain object with an array-like elements list", function () {
        const controls = $('<input name="a" value="1"><input name="b" value="2">').get();

        const formData = $({ elements: controls }).formToArray();
        const empty = $({ elements: null }).formToArray();

        assert.deepEqual(formData, [
          { name: "a", value: "1", type: "text", required: false },
          { name: "b", value: "2", type: "text", required: false },
        ]);
        assert.deepEqual(empty, []);
      });

      it("should skip custom elements in an elements list, even when their tag names contain input", function () {
        const named = (tag, name) =>
          Object.assign(document.createElement(tag), { name, value: "v" });
        const controls = [named("x-input", "x"), named("input-x", "y")].concat(
          $('<input name="a" value="1">').get(),
        );

        const names = $({ elements: controls })
          .formToArray()
          .map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should not call filtering when the form has no candidate elements", function () {
        const $form = $("<form></form>");
        let calls = 0;
        const filtering = function (element) {
          calls++;
          return element;
        };

        const formData = $form.formToArray(false, undefined, filtering);

        assert.deepEqual(formData, []);
        assert.strictEqual(calls, 0);
      });
    });

    describe("candidate elements", function () {
      it("should skip a descendant whose form attribute names another form", function () {
        $('<form id="ser-elsewhere"></form>').appendTo("#main");
        const $form = $(
          '<form id="ser-here"><input name="a" value="1"><input name="b" value="2" form="ser-elsewhere"></form>',
        ).appendTo("#main");

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should give outside controls only to the form that owns them", function () {
        const $first = $('<form id="ser-twice"><input name="a" value="1"></form>').appendTo(
          "#main",
        );
        const $second = $('<form id="ser-twice"><input name="b" value="2"></form>').appendTo(
          "#main",
        );
        $('<input name="out" value="o" form="ser-twice">').appendTo("#main");

        const first = $first.formToArray().map((field) => field.name);
        const second = $second.formToArray().map((field) => field.name);

        assert.deepEqual([first, second], [["a", "out"], ["b"]]);
      });

      it("should not give document controls to a detached form", function () {
        const $form = $('<form id="ser-detached"><input name="a" value="1"></form>');
        $('<input name="out" value="o" form="ser-detached">').appendTo("#main");

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should keep tree order for an outside control placed before the form", function () {
        $('<input name="out" value="o" form="ser-order">').appendTo("#main");
        const $form = $('<form id="ser-order"><input name="a" value="1"></form>').appendTo("#main");

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["out", "a"]);
      });

      it("should ignore outside fieldset and output elements that use the form attribute", function () {
        const $form = $('<form id="ser-outside-kinds"><input name="a" value="1"></form>').appendTo(
          "#main",
        );
        $(
          '<fieldset name="fs" form="ser-outside-kinds"></fieldset><output name="o" form="ser-outside-kinds">out</output>',
        ).appendTo("#main");

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should skip named elements that are not submittable, such as anchors and images", function () {
        const $form = $(
          '<form><a name="top">x</a><img name="pic" alt=""><input name="a" value="1"></form>',
        );

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should skip a form-associated custom element, which is not a submittable element", function () {
        if (!customElements.get("ser-custom-field")) {
          customElements.define(
            "ser-custom-field",
            class extends HTMLElement {
              static get formAssociated() {
                return true;
              }

              constructor() {
                super();
                this.internals = this.attachInternals();
              }

              get name() {
                return this.getAttribute("name");
              }

              get value() {
                return "from-property";
              }
            },
          );
        }
        const $form = $(
          '<form><ser-custom-field name="custom"></ser-custom-field></form>',
        ).appendTo("#main");
        $form.find("ser-custom-field")[0].internals.setFormValue("from-internals");
        const elements = [];

        const formData = $form.formToArray(false, elements);

        assert.deepEqual(formData, []);
        assert.deepEqual(elements, []);
      });

      it("should collect a descendant once when its form attribute names its own form", function () {
        const $form = $(
          '<form id="ser-own"><input name="a" value="1" form="ser-own"></form>',
        ).appendTo("#main");

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should skip named fieldset, output and object elements", function () {
        const $form = $(
          '<form><fieldset name="fs"><input name="a" value="1"></fieldset><output name="o">out</output><object name="obj"></object></form>',
        ).appendTo("#main");

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should skip named fieldset, output and object elements of a detached form", function () {
        const $form = $(
          '<form><fieldset name="fs"><input name="a" value="1"></fieldset><output name="o">out</output><object name="obj"></object></form>',
        );

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });
    });

    describe("filtering", function () {
      it("should call filtering with each candidate element and its index", function () {
        const $form = $(
          '<form><div><input name="a" value="1"></div><fieldset></fieldset><button>b</button></form>',
        );
        const calls = [];

        $form.formToArray(false, undefined, function (element, index) {
          calls.push([element, index]);
          return element;
        });

        assert.deepEqual(calls, [
          [$form.find("input")[0], 0],
          [$form.find("button")[0], 1],
        ]);
      });

      it("should substitute, splice and skip what filtering returns", function () {
        const $form = $(
          '<form><input name="a" value="1"><input name="b" value="2"><input name="c" value="3"></form>',
        );
        const substitute = $('<input name="x" value="9">')[0];
        const spliced = $('<input name="y" value="8">')[0];

        const names = $form
          .formToArray(false, undefined, function (element) {
            if (element.name === "a") {
              return substitute;
            }
            if (element.name === "b") {
              return [spliced, element];
            }
            return "not an element";
          })
          .map((field) => field.name);

        assert.deepEqual(names, ["x", "y", "b"]);
      });

      it("should ignore filtering when it is not a function", function () {
        const $form = $('<form><input name="a" value="1"><input name="b" value="2"></form>');

        const names = $form.formToArray(false, undefined, "a").map((field) => field.name);

        assert.deepEqual(names, ["a", "b"]);
      });
    });

    describe("skipped controls", function () {
      it("should skip controls inside a disabled fieldset", function () {
        const $form = $(
          '<form><fieldset disabled><input name="secret" value="s"><select name="sel"><option>o</option></select></fieldset><input name="a" value="1"></form>',
        );

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should keep controls in the first legend of a disabled fieldset", function () {
        const $form = $(
          '<form><fieldset disabled><legend><input name="kept" value="k"></legend><input name="b" value="2"></fieldset></form>',
        );

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["kept"]);
      });

      it("should skip selected options inside a disabled optgroup", function () {
        const $form = $(
          '<form><select name="s" multiple><optgroup disabled><option selected>x</option></optgroup><option selected>y</option></select></form>',
        );

        const values = $form.formToArray().map((field) => field.value);

        assert.deepEqual(values, ["y"]);
      });

      it("should skip controls without a name", function () {
        const $form = $(
          '<form><input value="x"><input name="" value="y"><div name="d"></div><input name="a" value="1"></form>',
        );

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should skip disabled controls", function () {
        const $form = $(
          '<form><input name="a" value="1" disabled><input name="b" value="2"></form>',
        );

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["b"]);
      });

      it("should skip button-type and reset-type controls", function () {
        const $form = $(
          '<form><input type="button" name="ib" value="1"><button type="button" name="bb" value="2">B</button><input type="reset" name="ir" value="3"><button type="reset" name="br" value="4">R</button><input name="a" value="1"></form>',
        );

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it('should send "on" for a checked checkbox without a value attribute', function () {
        const $form = $('<form><input type="checkbox" name="c" checked></form>');

        const formData = $form.formToArray();

        assert.deepEqual(formData, [{ name: "c", value: "on", type: "checkbox", required: false }]);
      });

      it("should include the clicked submit input at its position", function () {
        const $form = $(
          '<form><input name="a" value="1"><input type="submit" name="go" value="Go"><input name="b" value="2"></form>',
        );
        $form[0].clk = $form.find('[type="submit"]')[0];

        const formData = $form.formToArray();

        assert.deepEqual(formData, [
          { name: "a", value: "1", type: "text", required: false },
          { name: "go", value: "Go", type: "submit", required: false },
          { name: "b", value: "2", type: "text", required: false },
        ]);
      });

      it("should report required as undefined for a clicked button element", function () {
        const $form = $('<form><button name="go" value="Go">Go</button></form>');
        $form[0].clk = $form.find("button")[0];

        const formData = $form.formToArray();

        assert.deepEqual(formData, [
          { name: "go", value: "Go", type: "submit", required: undefined },
        ]);
      });

      it("should serialize a named submit button of a pseudo-form without a click", function () {
        const $div = $(
          '<div><input name="a" value="1"><input type="submit" name="go" value="Go"></div>',
        );

        const names = $div.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a", "go"]);
      });

      it("should not treat a submit button named clk as clicked", function () {
        const $form = $(
          '<form><input name="a" value="1"><input type="submit" name="clk" value="go"><input type="submit" name="other" value="no"></form>',
        );

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should serialize unchanged when controls shadow other form members", function () {
        const shadowed = [
          "submit",
          "reset",
          "ownerDocument",
          "id",
          "name",
          "length",
          "tagName",
          "type",
          "disabled",
          "form",
        ];

        const results = shadowed.map((name) =>
          $(`<form><input name="a" value="1"><input name="${name}" value="x"></form>`)
            .formToArray()
            .map((field) => [field.name, field.value]),
        );

        assert.deepEqual(
          results,
          shadowed.map((name) => [
            ["a", "1"],
            [name, "x"],
          ]),
        );
      });
    });

    describe("controls named like form members", function () {
      it("should serialize when a control named getAttribute shadows the form", function () {
        const $form = $('<form id="members"><input name="getAttribute" value="x"></form>');

        const formData = $form.formToArray();

        assert.deepEqual(
          formData.map((field) => [field.name, field.value]),
          [["getAttribute", "x"]],
        );
      });

      it("should serialize when controls named querySelectorAll and getRootNode shadow the form", function () {
        const $form = $(
          buildForm(
            '<input name="a" value="1"><input name="querySelectorAll"><input name="getRootNode">',
          ),
        );

        const formData = $form.formToArray();

        assert.deepEqual(
          formData.map((field) => field.name),
          ["a", "querySelectorAll", "getRootNode"],
        );
      });

      it("should serialize the document and a form in it when a named form shadows the document's querySelectorAll", function () {
        $('<form name="querySelectorAll"></form>').appendTo("#main");
        const $form = $('<form><input name="ser-shadowed" value="1"></form>').appendTo("#main");

        const formNames = $form.formToArray().map((field) => field.name);
        const documentNames = $(document)
          .formToArray()
          .map((field) => field.name);

        assert.deepEqual(formNames, ["ser-shadowed"]);
        assert.include(documentNames, "ser-shadowed");
      });
    });

    describe("image submitters", function () {
      it("should send an image button of a div that was not clicked as its name and value", function () {
        const $div = $(
          '<div><input name="a" value="1"><input type="image" name="map" value="go"></div>',
        );

        const pairs = $div.formToArray().map((field) => [field.name, field.value]);

        assert.deepEqual(pairs, [
          ["a", "1"],
          ["map", "go"],
        ]);
      });

      it("should skip every image input when nothing was clicked", function () {
        const $form = $(
          '<form><input type="image" name="i1" value="a"><input name="a" value="1"></form>',
        );

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should skip images and keep the clicked button in place", function () {
        const $form = $(
          '<form><input type="image" name="i1" value="a"><button name="go" value="Go">Go</button><input name="a" value="1"></form>',
        );
        $form[0].clk = $form.find("button")[0];

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["go", "a"]);
      });

      it("should not send a clicked image that is disabled", function () {
        const $disabled = $(
          '<form><input name="a" value="1"><input type="image" name="map" value="go" disabled></form>',
        );
        $disabled[0].clk = $disabled.find('[type="image"]')[0];

        const names = $disabled.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should send x and y for a clicked image without a name", function () {
        const $form = $(
          '<form><input name="a" value="1"><input type="image" value="go"><input name="b" value="2"></form>',
        );
        $form[0].clk = $form.find('[type="image"]')[0];
        $form[0].clk_x = 7;
        $form[0].clk_y = 9;
        const elements = [];

        const formData = $form.formToArray(false, elements);

        assert.deepEqual(
          formData.map((field) => [field.name, field.value]),
          [
            ["a", "1"],
            ["x", 7],
            ["y", 9],
            ["b", "2"],
          ],
        );
        assert.strictEqual(elements.length, 2);
      });

      it("should not send an unnamed image that was not clicked", function () {
        const $form = $('<form><input type="image" value="go"><input name="a" value="1"></form>');

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a"]);
      });

      it("should send the clicked image when it is the only control", function () {
        const $form = $('<form><input type="image" name="map" value="go"></form>');
        $form[0].clk = $form.find("input")[0];
        $form[0].clk_x = 4;
        $form[0].clk_y = 6;

        const formData = $form.formToArray();

        assert.deepEqual(formData, [
          { name: "map.x", value: 4 },
          { name: "map.y", value: 6 },
        ]);
      });

      it("should not send a clicked image that the form does not own", function () {
        const $form = $('<form><input name="a" value="1"></form>');
        $form[0].clk = $('<input type="image" name="far" value="v">')[0];
        $form[0].clk_x = 1;
        $form[0].clk_y = 2;

        const formData = $form.formToArray();

        assert.deepEqual(formData, [{ name: "a", value: "1", type: "text", required: false }]);
      });

      it("should not send a name=value pair for a clicked image with a value attribute", function () {
        const $form = $(
          '<form><input name="a" value="1"><input type="image" name="map" value="go"></form>',
        );
        $form[0].clk = $form.find('[type="image"]')[0];

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["a", "map.x", "map.y"]);
      });

      it("should leave the clicked image out of elements", function () {
        const $form = $(
          '<form><input name="a" value="1"><input type="image" name="map" value="go"></form>',
        );
        $form[0].clk = $form.find('[type="image"]')[0];
        const elements = [];

        $form.formToArray(false, elements);

        assert.deepEqual(elements, [$form.find('[name="a"]')[0]]);
      });

      it("should serialize missing click coordinates as empty values", function () {
        const $form = $(
          '<form><input name="a" value="1"><input type="image" name="map" value="go"></form>',
        );
        $form[0].clk = $form.find('[type="image"]')[0];

        const serialized = $form.formSerialize();

        assert.strictEqual(serialized, "a=1&map.x=&map.y=");
      });
    });

    describe("values", function () {
      it("should report the type and required state of scalar entries", function () {
        const $form = $(
          '<form><input name="r" value="1" required><textarea name="t">x</textarea><select name="s"><option value="o" selected>o</option></select></form>',
        );

        const formData = $form.formToArray();

        assert.deepEqual(formData, [
          { name: "r", value: "1", type: "text", required: true },
          { name: "t", value: "x", type: "textarea", required: false },
          { name: "s", value: "o", type: "select-one", required: false },
        ]);
      });

      it("should return name and value only for multi-select entries, across optgroups", function () {
        const $form = $(
          '<form><select name="m" multiple><optgroup label="g"><option selected>a</option></optgroup><option selected>b</option></select></form>',
        );

        const formData = $form.formToArray();

        assert.deepEqual(formData, [
          { name: "m", value: "a" },
          { name: "m", value: "b" },
        ]);
      });

      it("should send the option at selectedIndex for a select-one", function () {
        const $form = $(
          '<form><select name="s"><option value="x">x</option><option value="y">y</option></select></form>',
        );
        $form.find("select")[0].selectedIndex = 1;

        const formData = $form.formToArray();

        assert.deepEqual(formData, [
          { name: "s", value: "y", type: "select-one", required: false },
        ]);
      });

      it("should omit a select-one whose selected placeholder option is disabled but list it in elements", function () {
        const $form = $(
          '<form><select name="s"><option value="" selected disabled>Choose</option><option value="a">a</option></select></form>',
        );
        const elements = [];

        const formData = $form.formToArray(false, elements);

        assert.deepEqual(formData, []);
        assert.deepEqual(elements, [$form.find("select")[0]]);
      });

      it("should add a multi-select with only disabled selected options to elements without entries", function () {
        const $form = $(
          '<form><select name="m" multiple><option selected disabled>a</option><option>b</option></select></form>',
        );
        const elements = [];

        const formData = $form.formToArray(false, elements);

        assert.deepEqual(formData, []);
        assert.deepEqual(elements, [$form.find("select")[0]]);
      });

      it("should omit selects with no selected option and leave them out of elements", function () {
        const $form = $(
          '<form><select name="s" size="2"><option>a</option></select><select name="m" multiple><option>b</option></select></form>',
        );
        const elements = [];

        const formData = $form.formToArray(false, elements);

        assert.deepEqual(formData, []);
        assert.deepEqual(elements, []);
      });

      it("should keep line feeds in option values unchanged", function () {
        const $form = $('<form><select name="s"><option selected>x</option></select></form>');
        $form.find("option")[0].value = "a\nb";

        const formData = $form.formToArray();

        assert.strictEqual(formData[0].value, "a\nb");
      });

      it("should normalize line endings of a textarea and of a hidden input", function () {
        const $form = $(
          '<form><textarea name="t"></textarea><input type="hidden" name="lf"><input type="hidden" name="crlf"></form>',
        );
        $form.find("textarea").val("a\nb");
        $form.find('[name="lf"]')[0].value = "c\nd";
        $form.find('[name="crlf"]')[0].value = "e\r\nf";

        const values = $form.formToArray().map((field) => field.value);

        assert.deepEqual(values, ["a\r\nb", "c\r\nd", "e\r\nf"]);
      });

      it("should send a lone carriage return as CRLF on every jQuery version", function () {
        const $form = $('<form><input type="hidden" name="h"></form>');
        $form.find("input")[0].value = "a\rb\r";

        const formData = $form.formToArray();

        assert.strictEqual(formData[0].value, "a\r\nb\r\n");
      });

      it("should keep the value a jQuery valHook returns", function () {
        const $form = $('<form><input type="hidden" name="h" value="raw"></form>');
        const saved = $.valHooks.hidden;
        $.valHooks.hidden = {
          get: function () {
            return "hooked";
          },
        };

        try {
          const formData = $form.formToArray();

          assert.strictEqual(formData[0].value, "hooked");
        } finally {
          if (saved) {
            $.valHooks.hidden = saved;
          } else {
            delete $.valHooks.hidden;
          }
        }
      });

      it("should send UTF-8 for a hidden input named _charset_ in any ASCII case, whatever its value", function () {
        const $form = $(
          '<form><input type="hidden" name="_charset_" value="literal"><input type="hidden" name="_CharSet_"><input name="_charset_" value="text"></form>',
        );

        const pairs = $form.formToArray().map((field) => [field.name, field.value]);
        const serialized = $form.formSerialize();

        assert.deepEqual(pairs, [
          ["_charset_", "UTF-8"],
          ["_CharSet_", "UTF-8"],
          ["_charset_", "text"],
        ]);
        assert.strictEqual(serialized, "_charset_=UTF-8&_CharSet_=UTF-8&_charset_=text");
      });

      it("should keep the value of a hidden input whose name only contains _charset_", function () {
        const $form = $(
          '<form><input type="hidden" name="my_charset_" value="a"><input type="hidden" name="_charset_x" value="b"></form>',
        );

        const pairs = $form.formToArray().map((field) => [field.name, field.value]);

        assert.deepEqual(pairs, [
          ["my_charset_", "a"],
          ["_charset_x", "b"],
        ]);
      });
    });

    describe("dirname", function () {
      it("should send the direction of an input and a textarea right after their own fields", function () {
        const $form = $(
          '<form><input name="t" value="v" dirname="t.dir"><textarea name="area" dir="rtl" dirname="area.dir">x</textarea><input name="after" value="z"></form>',
        ).appendTo("#main");

        const pairs = $form.formToArray().map((field) => [field.name, field.value]);

        assert.deepEqual(pairs, [
          ["t", "v"],
          ["t.dir", "ltr"],
          ["area", "x"],
          ["area.dir", "rtl"],
          ["after", "z"],
        ]);
      });

      it("should send the direction that dir=auto finds in the value", function () {
        const $form = $(
          '<form><input name="t" dir="auto" value="\u05e9\u05dc\u05d5\u05dd" dirname="t.dir"></form>',
        ).appendTo("#main");

        const pairs = $form.formToArray().map((field) => [field.name, field.value]);

        assert.deepEqual(pairs[1], ["t.dir", "rtl"]);
      });

      it("should send the directionality, not the CSS direction, where the browser knows :dir()", function () {
        const $form = $(
          '<form><input name="t" value="v" dirname="t.dir" style="direction: rtl"></form>',
        ).appendTo("#main");

        const pairs = $form.formToArray().map((field) => [field.name, field.value]);

        assert.deepEqual(pairs[1], ["t.dir", "ltr"]);
      });

      it("should send the direction of a clicked submit input", function () {
        const $form = $(
          '<form dir="rtl"><input type="submit" name="go" value="Go" dirname="go.dir"></form>',
        ).appendTo("#main");
        $form[0].clk = $form.find("input")[0];

        const pairs = $form.formToArray().map((field) => [field.name, field.value]);

        assert.deepEqual(pairs, [
          ["go", "Go"],
          ["go.dir", "rtl"],
        ]);
      });

      it("should not send a direction for an empty dirname, an unsent control or an element without dirname", function () {
        const $form = $(
          '<form><input name="empty" value="1" dirname=""><input value="unnamed" dirname="u.dir"><input name="off" value="2" disabled dirname="off.dir"><input type="checkbox" name="c" checked dirname="c.dir"><select name="s" dirname="s.dir"><option selected>o</option></select><button name="b" value="3" dirname="b.dir">B</button></form>',
        ).appendTo("#main");
        $form[0].clk = $form.find("button")[0];

        const names = $form.formToArray().map((field) => field.name);

        assert.deepEqual(names, ["empty", "c", "s", "b"]);
      });

      describe("in a browser without :dir()", function () {
        // Makes the control's matches throw for :dir(), as a browser that does not know it does.
        function withoutDir(el) {
          el.matches = function (selector) {
            if (/:dir\(/.test(selector)) {
              throw new DOMException("unknown pseudo-class", "SyntaxError");
            }
            return Element.prototype.matches.call(this, selector);
          };
          return el;
        }

        it("should read the computed direction", function () {
          const $form = $(
            '<form><input name="l" value="1" dirname="l.dir"><input name="r" value="2" dir="rtl" dirname="r.dir"></form>',
          ).appendTo("#main");
          $form.find("input").each(function () {
            withoutDir(this);
          });

          const pairs = $form.formToArray().map((field) => [field.name, field.value]);

          assert.deepEqual(pairs, [
            ["l", "1"],
            ["l.dir", "ltr"],
            ["r", "2"],
            ["r.dir", "rtl"],
          ]);
        });

        it("should send ltr for a detached control, which has no computed direction", function () {
          const $form = $('<form><input name="r" value="2" dir="rtl" dirname="r.dir"></form>');
          withoutDir($form.find("input")[0]);

          const pairs = $form.formToArray().map((field) => [field.name, field.value]);

          assert.deepEqual(pairs[1], ["r.dir", "ltr"]);
        });
      });
    });

    describe("file inputs", function () {
      it("should return one File entry per selected file in FileList order", function () {
        const $form = $('<form><input type="file" name="up" multiple></form>');
        selectFiles($form.find("input")[0], ["one.txt", "two.txt"]);

        const formData = $form.formToArray();

        assert.deepEqual(
          formData.map((field) => [field.name, field.value instanceof File, field.value.name]),
          [
            ["up", true, "one.txt"],
            ["up", true, "two.txt"],
          ],
        );
        assert.deepEqual(
          formData.map((field) => Object.keys(field)),
          [
            ["name", "value", "type"],
            ["name", "value", "type"],
          ],
        );
      });

      it("should add a file input with selected files to elements once", function () {
        const $form = $('<form><input type="file" name="up" multiple></form>');
        const input = $form.find("input")[0];
        selectFiles(input, ["one.txt", "two.txt"]);
        const elements = [];

        $form.formToArray(false, elements);

        assert.deepEqual(elements, [input]);
      });

      it("should skip a disabled or unnamed file input", function () {
        const $form = $('<form><input type="file" name="up" disabled><input type="file"></form>');
        selectFiles($form.find("input")[0], ["one.txt"]);
        selectFiles($form.find("input")[1], ["two.txt"]);
        const elements = [];

        const formData = $form.formToArray(false, elements);

        assert.deepEqual(formData, []);
        assert.deepEqual(elements, []);
      });
    });

    describe("elements list", function () {
      it("should push each contributing control once in data order and keep existing contents", function () {
        const $form = $(
          '<form><input name="t" value="1"><select name="m" multiple><option selected>a</option><option selected>b</option></select><input type="checkbox" name="c" checked><input type="checkbox" name="u"></form>',
        );
        const elements = ["kept"];

        $form.formToArray(false, elements);

        assert.deepEqual(elements, [
          "kept",
          $form.find('[name="t"]')[0],
          $form.find("select")[0],
          $form.find('[name="c"]')[0],
        ]);
      });

      it("should throw a TypeError when elements has no push method", function () {
        const $form = $('<form><input name="a" value="1"></form>');

        const serialize = () => $form.formToArray(false, {});

        assert.throws(serialize, TypeError);
      });
    });
  });

  describe("formSerialize", function () {
    it("should encode a lone surrogate as U+FFFD like a native submission", function () {
      const $form = $('<form><input name="q"><input name="ok" value="1"></form>');
      $form.find("[name=q]").val("a\uD800b\uDC00");
      $form.find("[name=ok]").attr("name", "n\uDBFF");

      const s = $form.formSerialize();

      assert.equal(s, "q=a%EF%BF%BDb%EF%BF%BD&n%EF%BF%BD=1");
    });

    it("should produce one query-string pair per successful field", function () {
      const $form = $("#form1");

      const s = $form.formSerialize();

      assert.ok(s.constructor == String, "type check");
      assert.ok(s.split("&").length == 13, "string array length");
    });

    it("should serialize input elements that are not inside a form", function () {
      const $fields = $("#pseudo *");

      const s = $fields.fieldSerialize();

      assert.ok(s.constructor == String, "type check");
      assert.ok(s.split("&").length == 3, "string array length");
    });

    it("should return the $.param string of the first form's fields", function () {
      const $form = $('<form><input name="a" value="1"><input name="b" value="2"></form>');

      const serialized = $form.formSerialize();

      assert.strictEqual(serialized, "a=1&b=2");
    });

    it("should return an empty string for an empty selection and serialize only the first form", function () {
      const $forms = $(
        '<form><input name="first" value="1"></form><form><input name="second" value="2"></form>',
      );

      const empty = $(".missing-form").formSerialize();
      const serialized = $forms.formSerialize();

      assert.strictEqual(empty, "");
      assert.strictEqual(serialized, "first=1");
    });

    it("should encode spaces as + on every jQuery version, as a native submission does", function () {
      const $form = $('<form><input name="a" value="x y"></form>');

      const serialized = $form.formSerialize();

      assert.strictEqual(serialized, "a=x+y");
    });

    it("should send the clicked image in tree order and ignore its argument", function () {
      const $form = $(
        '<form><input name="a" value="1"><input type="image" name="map" value="go"><input name="b" value="2"></form>',
      );
      $form[0].clk = $form.find('[type="image"]')[0];
      $form[0].clk_x = 3;
      $form[0].clk_y = 4;

      const plain = $form.formSerialize();
      const flagged = $form.formSerialize(false);

      assert.strictEqual(plain, "a=1&map.x=3&map.y=4&b=2");
      assert.strictEqual(flagged, plain);
    });

    it("should send the file name when a file is selected", function () {
      const $form = $('<form><input name="a" value="1"><input type="file" name="up"></form>');
      selectFiles($form.find('[type="file"]')[0], ["x.txt"]);

      const serialized = $form.formSerialize();

      assert.strictEqual(serialized, "a=1&up=x.txt");
    });
  });

  describe("fieldValue", function () {
    function withReplacedFieldValue(replacement, run) {
      const saved = $.fieldValue;
      $.fieldValue = replacement;

      try {
        return run();
      } finally {
        $.fieldValue = saved;
      }
    }

    function sentBy($form) {
      let body;
      $form.ajaxSubmit({
        beforeSend: function (xhr, settings) {
          body = settings.data;
          return false;
        },
      });

      return body;
    }

    it("should not change what formToArray, formSerialize, fieldSerialize or ajaxSubmit send when a page replaces it", function () {
      const $form = $(
        '<form method="post" action="ajax/text.html"><input name="a" value="1"></form>',
      );
      $form.appendTo("#main");

      const results = withReplacedFieldValue(
        () => "over",
        () => [
          $form.formToArray().map((field) => field.value),
          $form.formSerialize(),
          $form.find("input").fieldSerialize(),
          sentBy($form),
        ],
      );

      assert.deepEqual(results, [["1"], "a=1", "a=1", "a=1"]);
    });

    it("should still send a control for which a replacement returns undefined", function () {
      const $form = $('<form><input name="a" value="1"></form>');

      const results = withReplacedFieldValue(
        () => undefined,
        () => [$form.formSerialize(), $form.find("input").fieldSerialize()],
      );

      assert.deepEqual(results, ["a=1", "a=1"]);
    });

    it("should be read by fieldValue when a page replaces it", function () {
      const $input = $('<input name="a" value="1">');

      const results = withReplacedFieldValue(
        (el) => (el.value === "1" ? "over" : undefined),
        () => [$input.fieldValue(), $input.val("2").fieldValue()],
      );

      assert.deepEqual(results, [["over"], []]);
    });

    describe("when a jQuery valHook changes a value", function () {
      function withHiddenValHook(run) {
        const saved = $.valHooks.hidden;
        $.valHooks.hidden = { get: () => "hooked" };

        try {
          return run();
        } finally {
          if (saved) {
            $.valHooks.hidden = saved;
          } else {
            delete $.valHooks.hidden;
          }
        }
      }

      it("should send the hooked value from formToArray, formSerialize, fieldSerialize and ajaxSubmit, and read it with fieldValue and $.fieldValue", function () {
        const $form = $(
          '<form method="post" action="ajax/text.html"><input type="hidden" name="h" value="raw"></form>',
        );
        $form.appendTo("#main");
        const $input = $form.find("input");

        const results = withHiddenValHook(() => [
          $form.formToArray().map((field) => field.value),
          $form.formSerialize(),
          $input.fieldSerialize(),
          sentBy($form),
          $input.fieldValue(),
          $.fieldValue($input[0]),
        ]);

        assert.deepEqual(results, [
          ["hooked"],
          "h=hooked",
          "h=hooked",
          "h=hooked",
          ["hooked"],
          "hooked",
        ]);
      });
    });

    it("should return null for a control inside a disabled fieldset", function () {
      const input = $('<fieldset disabled><input name="a" value="1"></fieldset>').find("input")[0];

      const value = $.fieldValue(input);

      assert.strictEqual(value, null);
    });

    // #600: the document and text nodes have no tag name.
    it("should return no values for nodes without a tag name", function () {
      const $nodes = $([document, document.createTextNode("text")]);

      const values = $nodes.fieldValue(false);

      assert.deepEqual(values, ["", ""]);
    });

    it("should return null for an unselected select when success is not required", function () {
      const select = $('<select name="choice"><option>a</option></select>')[0];
      select.selectedIndex = -1;

      const value = $.fieldValue(select, false);

      assert.strictEqual(value, null);
    });

    it("should omit unsuccessful controls by default", function () {
      const $fields = $(
        '<div><input value="unnamed"><input name="disabled" value="x" disabled><input type="reset" name="reset" value="x"><select name="empty"><option>one</option></select></div>',
      ).find(":input");
      $fields.filter("select")[0].selectedIndex = -1;

      const values = $fields.fieldValue();

      assert.deepEqual(values, []);
    });

    it("should normalize line endings in scalar values", function () {
      const $textarea = $('<textarea name="message">first\nsecond</textarea>');

      const values = $textarea.fieldValue();

      assert.deepEqual(values, ["first\r\nsecond"]);
    });

    it("should return an empty array for an empty selection", function () {
      const $fields = $();

      const values = $fields.fieldValue();

      assert.deepEqual(values, []);
    });

    it("should treat any falsy successful other than undefined as false", function () {
      const $checkbox = $('<input type="checkbox" name="c" value="v">');

      const values = [null, 0, ""].map((successful) => $checkbox.fieldValue(successful));

      assert.deepEqual(values, [["v"], ["v"], ["v"]]);
    });

    it("should return an empty array for a select-one whose selected option is disabled", function () {
      const select = $(
        '<select name="s"><option value="" selected disabled>Choose</option><option value="a">a</option></select>',
      )[0];

      const value = $.fieldValue(select);

      assert.deepEqual(value, []);
    });

    it("should return null for button-type controls and an unclicked image", function () {
      const $form = $(
        '<form><input type="button" name="ib" value="1"><button type="button" name="bb" value="2">B</button><input type="image" name="im" value="3"></form>',
      );

      const values = $form
        .find("input, button")
        .get()
        .map((el) => $.fieldValue(el));

      assert.deepEqual(values, [null, null, null]);
    });

    it("should return the value of unnamed and disabled controls when successful is false", function () {
      const unnamed = $('<input value="x">')[0];
      const disabled = $('<input name="d" value="y" disabled>')[0];

      const values = [$.fieldValue(unnamed, false), $.fieldValue(disabled, false)];

      assert.deepEqual(values, ["x", "y"]);
    });

    it("should return the value of the clicked submit button", function () {
      const $form = $('<form><input type="submit" name="go" value="Go"></form>');
      const submit = $form.find("input")[0];
      $form[0].clk = submit;

      const value = $.fieldValue(submit);

      assert.strictEqual(value, "Go");
    });

    it("should return null for a document and a text node by default", function () {
      const text = document.createTextNode("text");

      const values = [$.fieldValue(document), $.fieldValue(text)];

      assert.deepEqual(values, [null, null]);
    });

    it("should return only successful values when successful is true", function () {
      const expectedCheckbox = ["8", "10"];
      const expectedMultiple = ["3", "4"];

      const input = $("#fieldTest input").fieldValue(true);
      const anyField = $("#fieldTest :input").fieldValue(true);
      const hidden = $("#fieldTest input:hidden").fieldValue(true);
      const password = $("#fieldTest :password").fieldValue(true);
      const radio = $("#fieldTest :radio").fieldValue(true);
      const select = $("#fieldTest select").fieldValue(true);
      const checkbox = $("#fieldTest :checkbox").fieldValue(true);
      const multiple = $("#fieldTest [name=B]").fieldValue(true);

      assert.ok("5" == input[0], "input");
      assert.ok("1" == anyField[0], ":input");
      assert.ok("5" == hidden[0], ":hidden");
      assert.ok("14" == password[0], ":password");
      assert.ok("12" == radio[0], ":radio");
      assert.ok("1" == select[0], "select");
      assert.ok(
        checkbox.length == expectedCheckbox.length,
        "result size check (checkbox): " + checkbox.length + "=" + expectedCheckbox.length,
      );
      for (let i = 0; i < checkbox.length; i++) {
        assert.ok(checkbox[i] == expectedCheckbox[i], expectedCheckbox[i]);
      }
      assert.ok(
        multiple.length == expectedMultiple.length,
        "result size check (select-multiple): " + multiple.length + "=" + expectedMultiple.length,
      );
      for (let i = 0; i < multiple.length; i++) {
        assert.ok(multiple[i] == expectedMultiple[i], expectedMultiple[i]);
      }
    });

    it("should return every value when successful is false", function () {
      const expectedCheckbox = ["8", "9", "10"];
      const expectedRadio = ["11", "12", "13"];
      const expectedMultiple = ["3", "4"];

      const input = $("#fieldTest input").fieldValue(false);
      const anyField = $("#fieldTest :input").fieldValue(false);
      const hidden = $("#fieldTest input:hidden").fieldValue(false);
      const password = $("#fieldTest :password").fieldValue(false);
      const select = $("#fieldTest select").fieldValue(false);
      const checkbox = $("#fieldTest :checkbox").fieldValue(false);
      const radio = $("#fieldTest :radio").fieldValue(false);
      const multiple = $("#fieldTest [name=B]").fieldValue(false);

      assert.ok("5" == input[0], "input");
      assert.ok("1" == anyField[0], ":input");
      assert.ok("5" == hidden[0], ":hidden");
      assert.ok("14" == password[0], ":password");
      assert.ok("1" == select[0], "select");
      assert.ok(
        checkbox.length == expectedCheckbox.length,
        "result size check (checkbox): " + checkbox.length + "=" + expectedCheckbox.length,
      );
      for (let i = 0; i < checkbox.length; i++) {
        assert.ok(checkbox[i] == expectedCheckbox[i], expectedCheckbox[i]);
      }
      assert.ok(
        radio.length == expectedRadio.length,
        "result size check (radio): " + radio.length + "=" + expectedRadio.length,
      );
      for (let i = 0; i < radio.length; i++) {
        assert.ok(radio[i] == expectedRadio[i], expectedRadio[i]);
      }
      assert.ok(
        multiple.length == expectedMultiple.length,
        "result size check (select-multiple): " + multiple.length + "=" + expectedMultiple.length,
      );
      for (let i = 0; i < multiple.length; i++) {
        assert.ok(multiple[i] == expectedMultiple[i], expectedMultiple[i]);
      }
    });
  });

  describe("fieldSerialize", function () {
    it("should encode a lone surrogate as U+FFFD like a native submission", function () {
      const $input = $('<input name="q">').val("\uDC00x\uD800");

      const s = $input.fieldSerialize();

      assert.equal(s, "q=%EF%BF%BDx%EF%BF%BD");
    });

    // Shared Assert step: the serialized pairs match `expected`, in order.
    function assertPairs(serialized, expected) {
      const result = serialized.split("&");

      assert.ok(
        result.length == expected.length,
        "result size check: " + result.length + "=" + expected.length,
      );
      for (let i = 0; i < result.length; i++) {
        assert.ok(result[i] == expected[i], expected[i] + " = " + result[i]);
      }
    }

    it("should serialize only successful inputs when successful is true", function () {
      const expected = ["C=5", "D=6", "F=8", "F=10", "G=12", "H=14"];

      const result = $("#fieldTest input").fieldSerialize(true);

      assertPairs(result, expected);
    });

    it("should serialize only successful fields of every kind when successful is true", function () {
      const expected = ["A=1", "B=3", "B=4", "C=5", "D=6", "E=7", "F=8", "F=10", "G=12", "H=14"];

      const result = $("#fieldTest :input").fieldSerialize(true);

      assertPairs(result, expected);
    });

    it("should serialize every field when successful is false", function () {
      const expected = [
        "A=1",
        "B=3",
        "B=4",
        "C=5",
        "D=6",
        "E=7",
        "F=8",
        "F=9",
        "F=10",
        "G=11",
        "G=12",
        "G=13",
        "H=14",
        "I=15",
        "J=16",
      ];

      const result = $("#fieldTest :input").fieldSerialize(false);

      assertPairs(result, expected);
    });

    it("should serialize the selected options of a select-multiple", function () {
      const expected = ["B=3", "B=4"];

      const result = $("#fieldTest [name=B]").fieldSerialize(true);

      assertPairs(result, expected);
    });

    it("should serialize only checked checkboxes when successful is true", function () {
      const expected = ["F=8", "F=10"];

      const result = $("#fieldTest :checkbox").fieldSerialize(true);

      assertPairs(result, expected);
    });

    it("should serialize every checkbox when successful is false", function () {
      const expected = ["F=8", "F=9", "F=10"];

      const result = $("#fieldTest :checkbox").fieldSerialize(false);

      assertPairs(result, expected);
    });

    it("should serialize only the checked radio when successful is true", function () {
      const expected = ["G=12"];

      const result = $("#fieldTest :radio").fieldSerialize(true);

      assertPairs(result, expected);
    });

    it("should serialize every radio when successful is false", function () {
      const expected = ["G=11", "G=12", "G=13"];

      const result = $("#fieldTest :radio").fieldSerialize(false);

      assertPairs(result, expected);
    });

    it("should ignore unnamed fields and encode repeated select values", function () {
      const $fields = $(
        '<div><input value="ignored"><select name="choice" multiple><option selected value="a b">A</option><option selected value="c">C</option></select></div>',
      ).find(":input");

      const result = $fields.fieldSerialize();

      assert.strictEqual(result, "choice=a+b&choice=c");
    });

    it("should skip unnamed fields when successful is false", function () {
      const $fields = $('<input value="x"><input name="a" value="1">');

      const result = $fields.fieldSerialize(false);

      assert.strictEqual(result, "a=1");
    });

    it("should return an empty string for an empty selection", function () {
      const $fields = $();

      const result = $fields.fieldSerialize();

      assert.strictEqual(result, "");
    });

    it("should serialize a file input's value string", function () {
      const $input = $('<input type="file" name="up">');
      selectFiles($input[0], ["x.txt"]);

      const result = $input.fieldSerialize();

      assert.strictEqual(result, "up=C%3A%5Cfakepath%5Cx.txt");
    });

    it("should skip forms", function () {
      const $form = $('<form name="other"><input name="a" value="1"></form>');

      const result = $form.fieldSerialize();

      assert.strictEqual(result, "");
    });
  });
});
