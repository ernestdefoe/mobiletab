import app from 'flarum/admin/app';
import Extend from 'flarum/common/extenders';
import TabEditor from './components/TabEditor';

const KEY = 'ernestdefoe-mobile-tab.';

export default [
  new Extend.Admin()
    // The whole tab bar is configured through one custom component, bound to the
    // 'tabs' setting (a JSON string) via the AdminPage save stream.
    .customSetting(function (this: any) {
      return TabEditor.component({ stream: this.setting(KEY + 'tabs') });
    }, 100)
    .setting(
      () => ({
        setting: KEY + 'pinned_box',
        type: 'select',
        label: app.translator.trans('ernestdefoe-mobile-tab.admin.pinned_box_label'),
        help: app.translator.trans('ernestdefoe-mobile-tab.admin.pinned_box_help'),
        options: {
          hide: app.translator.trans('ernestdefoe-mobile-tab.admin.pinned_box_hide'),
          lift: app.translator.trans('ernestdefoe-mobile-tab.admin.pinned_box_lift'),
        },
      }),
      90
    ),
];
