import React from 'react';
import {
  type EmitterSubscription,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  View,
} from 'react-native';
import { ThemeProvider } from '@pennyspring/theme';
import { withTiming } from 'react-native-reanimated';
import renderer, { act } from 'react-test-renderer';
import { Button } from '../src/Button';
import { Popup } from '../src/Popup';

type MockPanHandlers = {
  onBegin?: () => void;
  onUpdate?: (event: { translationY: number }) => void;
  onEnd?: () => void;
};

const mockPanHandlers: MockPanHandlers = {};

jest.mock('react-native-gesture-handler', () => {
  const ReactLocal = require('react');

  const createPanGesture = () => {
    const gesture = {
      runOnJS: () => gesture,
      enabled: () => gesture,
      onBegin: (handler: () => void) => {
        mockPanHandlers.onBegin = handler;
        return gesture;
      },
      onUpdate: (handler: (event: { translationY: number }) => void) => {
        mockPanHandlers.onUpdate = handler;
        return gesture;
      },
      onEnd: (handler: () => void) => {
        mockPanHandlers.onEnd = handler;
        return gesture;
      },
    };

    return gesture;
  };

  return {
    Gesture: { Pan: createPanGesture },
    GestureDetector: ({ children }: { children: React.ReactNode }) =>
      ReactLocal.createElement(ReactLocal.Fragment, undefined, children),
  };
});

function dragHandle(translationY: number): void {
  act(() => {
    mockPanHandlers.onBegin?.();
    mockPanHandlers.onUpdate?.({ translationY });
    mockPanHandlers.onEnd?.();
  });
}

type KeyboardHandler = (event: {
  endCoordinates?: {
    height?: number;
    screenY?: number;
  };
}) => void;

function createKeyboardSubscription(): EmitterSubscription {
  return {
    remove: jest.fn(),
  } as unknown as EmitterSubscription;
}

describe('Popup.FloatingPanel', () => {
  it('disables body scrolling by default and enables it when requested', () => {
    let defaultRenderer: renderer.ReactTestRenderer;
    let scrollableRenderer: renderer.ReactTestRenderer;

    act(() => {
      defaultRenderer = renderer.create(
        <Popup.FloatingPanel defaultOpen>content</Popup.FloatingPanel>,
      );
      scrollableRenderer = renderer.create(
        <Popup.FloatingPanel bodyScrollable defaultOpen scrollEnabled>
          content
        </Popup.FloatingPanel>,
      );
    });

    const defaultBody = defaultRenderer!.root.findByProps({
      testID: 'floating-panel-body',
    });

    expect(defaultBody.type).toBe(ScrollView);
    expect(defaultBody.props.scrollEnabled).toBe(false);
    const scrollableBody = scrollableRenderer!.root.findByProps({
      testID: 'floating-panel-body',
    });

    expect(scrollableBody.type).toBe(ScrollView);
    expect(scrollableBody.props.scrollEnabled).toBe(true);
  });

  beforeEach(() => {
    jest.restoreAllMocks();
    mockPanHandlers.onBegin = undefined;
    mockPanHandlers.onUpdate = undefined;
    mockPanHandlers.onEnd = undefined;
  });

  it('places the drag handle at top for bottom position', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel defaultOpen position="bottom">
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    const tree = JSON.stringify(testRenderer!.toJSON());
    expect(tree.indexOf('floating-panel-handle')).toBeGreaterThan(-1);
    expect(tree.indexOf('floating-panel-handle')).toBeLessThan(
      tree.indexOf('content'),
    );
  });

  it('places the drag handle at bottom for top position', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel defaultOpen position="top">
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    const tree = JSON.stringify(testRenderer!.toJSON());
    expect(tree.indexOf('floating-panel-handle')).toBeGreaterThan(
      tree.indexOf('content'),
    );
  });

  it('uses a plain view for the body when bodyScrollable is false', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel bodyScrollable={false} defaultOpen>
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    const panelBody = testRenderer!.root.findByProps({
      testID: 'floating-panel-body',
    });

    expect(panelBody.type).toBe(View);
    expect(testRenderer!.root.findAllByType(ScrollView)).toHaveLength(0);
  });

  it('uses the height prop as the panel height', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel defaultOpen height={320}>
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    const popupBody = testRenderer!.root.findByProps({
      testID: 'popup-body',
    });
    const flattenedStyle = StyleSheet.flatten(popupBody.props.style);

    expect(flattenedStyle.height).toBe(320);
  });

  it('opens at 60% of the viewport height by default', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel defaultOpen>
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    const popupBody = testRenderer!.root.findByProps({
      testID: 'popup-body',
    });
    const flattenedStyle = StyleSheet.flatten(popupBody.props.style);

    expect(flattenedStyle.height).toBe(800.4);
  });

  it('renders footer and default action buttons by default', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel defaultOpen>
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    expect(
      testRenderer!.root.findByProps({
        testID: 'floating-panel-footer',
      }),
    ).toBeTruthy();
    expect(
      testRenderer!.root.findByProps({
        testID: 'floating-panel-cancel-button',
      }),
    ).toBeTruthy();
    expect(
      testRenderer!.root.findByProps({
        testID: 'floating-panel-ok-button',
      }),
    ).toBeTruthy();
    expect(JSON.stringify(testRenderer!.toJSON())).toContain('取消');
    expect(JSON.stringify(testRenderer!.toJSON())).toContain('确定');
  });

  it('does not render action button slots when they are null', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel defaultOpen cancel={null} ok={null}>
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    expect(
      testRenderer!.root.findAllByProps({
        testID: 'floating-panel-footer',
      }),
    ).toHaveLength(0);
    expect(
      testRenderer!.root.findAllByProps({
        testID: 'floating-panel-cancel-button',
      }),
    ).toHaveLength(0);
    expect(
      testRenderer!.root.findAllByProps({
        testID: 'floating-panel-ok-button',
      }),
    ).toHaveLength(0);
  });

  it('renders only the ok button when cancel is null', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel cancel={null} defaultOpen okText="Save">
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    expect(
      testRenderer!.root.findByProps({
        testID: 'floating-panel-footer',
      }),
    ).toBeTruthy();
    expect(
      testRenderer!.root.findAllByProps({
        testID: 'floating-panel-cancel-button',
      }),
    ).toHaveLength(0);
    expect(
      testRenderer!.root.findByProps({
        testID: 'floating-panel-ok-button',
      }),
    ).toBeTruthy();
    expect(JSON.stringify(testRenderer!.toJSON())).toContain('Save');
    expect(JSON.stringify(testRenderer!.toJSON())).not.toContain('取消');
  });

  it('applies size-based title text and default button sizes', () => {
    const titleTextSizeByPanelSize = {
      small: 'md',
      normal: 'lg',
      large: 'xl',
    } as const;

    Object.entries(titleTextSizeByPanelSize).forEach(
      ([size, titleTextSize]) => {
        let testRenderer: renderer.ReactTestRenderer;

        act(() => {
          testRenderer = renderer.create(
            <Popup.FloatingPanel
              cancelText="Cancel"
              defaultOpen
              okText="OK"
              size={size as keyof typeof titleTextSizeByPanelSize}
              titleText="Panel title"
            >
              <RNText>content</RNText>
            </Popup.FloatingPanel>,
          );
        });

        const titleText = testRenderer!.root.findByProps({
          testID: 'floating-panel-title-text',
        });
        const defaultButtons = testRenderer!.root.findAllByType(Button);

        expect(titleText.props.size).toBe(titleTextSize);
        expect(defaultButtons).toHaveLength(2);
        defaultButtons.forEach(button => {
          expect(button.props.size).toBe(size);
        });
      },
    );
  });

  it('keeps the committed height while dragging and commits it on release', () => {
    const onChange = jest.fn();
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel defaultOpen height={320} onChange={onChange}>
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    act(() => {
      mockPanHandlers.onBegin?.();
      mockPanHandlers.onUpdate?.({ translationY: -100 });
    });

    const draggingStyle = StyleSheet.flatten(
      testRenderer!.root.findByProps({ testID: 'popup-body' }).props.style,
    );

    expect(draggingStyle.height).toBe(320);
    expect(onChange).not.toHaveBeenCalled();

    act(() => {
      mockPanHandlers.onEnd?.();
    });

    const releasedStyle = StyleSheet.flatten(
      testRenderer!.root.findByProps({ testID: 'popup-body' }).props.style,
    );

    expect(releasedStyle.height).toBe(420);
    expect(onChange).toHaveBeenCalledWith(420);
  });

  it('clamps the dragged height to maxHeight', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel defaultOpen height={320} maxHeight={400}>
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    dragHandle(-300);

    const popupBody = testRenderer!.root.findByProps({
      testID: 'popup-body',
    });
    const flattenedStyle = StyleSheet.flatten(popupBody.props.style);

    expect(flattenedStyle.height).toBe(400);
  });

  it('resolves percentage height against the viewport height', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel defaultOpen height="50%">
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    const popupBody = testRenderer!.root.findByProps({
      testID: 'popup-body',
    });
    const flattenedStyle = StyleSheet.flatten(popupBody.props.style);

    expect(flattenedStyle.height).toBe(667);
  });

  it('resolves percentage minHeight and maxHeight before clamping value', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel
          defaultOpen
          maxHeight="50%"
          minHeight="25%"
          value={800}
        >
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    const popupBody = testRenderer!.root.findByProps({
      testID: 'popup-body',
    });
    const flattenedStyle = StyleSheet.flatten(popupBody.props.style);

    expect(flattenedStyle.height).toBe(667);
  });

  it('moves bottom panel above keyboard when keyboard avoiding is enabled', () => {
    const handlers: KeyboardHandler[] = [];
    jest.spyOn(Keyboard, 'addListener').mockImplementation((_, handler) => {
      handlers.push(handler as KeyboardHandler);

      return createKeyboardSubscription();
    });

    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel defaultOpen keyboardAvoiding position="bottom">
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    act(() => {
      handlers[0]({ endCoordinates: { height: 280, screenY: 560 } });
    });

    const popupLayout = testRenderer!.root.findByProps({
      testID: 'popup-layout',
    });
    const flattenedStyle = StyleSheet.flatten(popupLayout.props.style);

    expect(flattenedStyle.bottom).toBe(280);
    expect(withTiming).toHaveBeenLastCalledWith(
      280,
      expect.objectContaining({
        duration: expect.any(Number),
        easing: expect.any(Function),
      }),
    );
  });

  it('renders titleText inside the header slot', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel defaultOpen titleText="Panel title">
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    expect(JSON.stringify(testRenderer!.toJSON())).toContain('Panel title');
    expect(
      testRenderer!.root.findByProps({
        testID: 'floating-panel-header',
      }),
    ).toBeTruthy();
  });

  it('does not render header when title slot is null', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel defaultOpen title={null} titleText="Panel title">
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    expect(
      testRenderer!.root.findAllByProps({
        testID: 'floating-panel-header',
      }),
    ).toHaveLength(0);
    expect(
      testRenderer!.root.findAllByProps({
        testID: 'floating-panel-title-text',
      }),
    ).toHaveLength(0);
  });

  it('fires onCancel before onOpenChange when cancel is pressed', () => {
    const calls: string[] = [];
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel
          cancelText="Cancel"
          defaultOpen
          onCancel={() => calls.push('cancel')}
          onOpenChange={nextOpen => calls.push(`open:${nextOpen}`)}
        >
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    act(() => {
      testRenderer!.root
        .findByProps({
          testID: 'floating-panel-cancel-button',
        })
        .props.onPress();
    });

    expect(calls).toEqual(['cancel', 'open:false']);
    expect(testRenderer!.toJSON()).toBeNull();
  });

  it('fires onOk before closing when ok is pressed', async () => {
    const calls: string[] = [];
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel
          defaultOpen
          okText="Save"
          onOk={() => {
            calls.push('ok');
          }}
          onOpenChange={nextOpen => calls.push(`open:${nextOpen}`)}
        >
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    await act(async () => {
      await testRenderer!.root
        .findByProps({
          testID: 'floating-panel-ok-button',
        })
        .props.onPress();
    });

    expect(calls).toEqual(['ok', 'open:false']);
    expect(testRenderer!.toJSON()).toBeNull();
  });

  it('keeps open when onOk returns false', async () => {
    const onOpenChange = jest.fn();
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel
          defaultOpen
          okText="Save"
          onOk={() => false}
          onOpenChange={onOpenChange}
        >
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    await act(async () => {
      await testRenderer!.root
        .findByProps({
          testID: 'floating-panel-ok-button',
        })
        .props.onPress();
    });

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(JSON.stringify(testRenderer!.toJSON())).toContain('content');
  });

  it('passes cancel and confirm actions to renderHeader and renderFooter', async () => {
    const calls: string[] = [];
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel
          closeOnCancel={false}
          defaultOpen
          onCancel={() => calls.push('cancel')}
          onOk={() => {
            calls.push('ok');
          }}
          renderFooter={({ confirm }) => (
            <Pressable onPress={confirm} testID="custom-confirm" />
          )}
          renderHeader={({ cancel }) => (
            <Pressable onPress={cancel} testID="custom-cancel" />
          )}
        >
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    act(() => {
      testRenderer!.root
        .findByProps({
          testID: 'custom-cancel',
        })
        .props.onPress();
    });

    await act(async () => {
      await testRenderer!.root
        .findByProps({
          testID: 'custom-confirm',
        })
        .props.onPress();
    });

    expect(calls).toEqual(['cancel', 'ok']);
    expect(testRenderer!.toJSON()).toBeNull();
  });

  it.each([
    ['small', 11, 3],
    ['normal', 13, 5],
    ['large', 17, 7],
  ] as const)(
    'maps %s size to floating panel spacing tokens',
    (size, expectedPadding, expectedActionGap) => {
      let testRenderer: renderer.ReactTestRenderer;

      act(() => {
        testRenderer = renderer.create(
          <ThemeProvider
            config={{
              token: {
                marginXXS: 3,
                marginXS: 5,
                marginSM: 7,
                margin: 29,
                marginMD: 31,
                paddingSM: 11,
                padding: 13,
                paddingMD: 17,
              },
            }}
          >
            <Popup.FloatingPanel
              cancelText="Cancel"
              defaultOpen
              okText="OK"
              size={size}
              titleText="Panel title"
            >
              <RNText>content</RNText>
            </Popup.FloatingPanel>
          </ThemeProvider>,
        );
      });

      const header = testRenderer!.root.findByProps({
        testID: 'floating-panel-header',
      });
      const footer = testRenderer!.root.findByProps({
        testID: 'floating-panel-footer',
      });
      const panelBody = testRenderer!.root.findByProps({
        testID: 'floating-panel-body',
      });
      const headerStyle = StyleSheet.flatten(header.props.style);
      const panelBodyStyle = StyleSheet.flatten(
        panelBody.props.contentContainerStyle,
      );
      const footerStyle = StyleSheet.flatten(footer.props.style);

      expect(headerStyle.paddingHorizontal).toBe(expectedPadding);
      expect(panelBodyStyle.paddingHorizontal).toBe(expectedPadding);
      expect(footerStyle.paddingHorizontal).toBe(expectedPadding);
      expect(footerStyle.gap).toBe(expectedActionGap);
    },
  );

  it('keeps panel open when closeOnCancel is false and cancel button is pressed', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel closeOnCancel={false} defaultOpen>
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    act(() => {
      testRenderer!.root
        .findByProps({
          testID: 'floating-panel-cancel-button',
        })
        .props.onPress();
    });

    expect(testRenderer!.toJSON()).not.toBeNull();
    expect(JSON.stringify(testRenderer!.toJSON())).toContain('content');
  });

  it('keeps panel open when closeOnOk is false and onOk succeeds', async () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel
          closeOnOk={false}
          defaultOpen
          okText="Save"
          onOk={() => {}}
        >
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    await act(async () => {
      await testRenderer!.root
        .findByProps({
          testID: 'floating-panel-ok-button',
        })
        .props.onPress();
    });

    expect(testRenderer!.toJSON()).not.toBeNull();
    expect(JSON.stringify(testRenderer!.toJSON())).toContain('content');
  });

  it('reports the committed height via onChange once when value is controlled', () => {
    const onChange = jest.fn();

    act(() => {
      renderer.create(
        <Popup.FloatingPanel
          defaultOpen
          height={320}
          onChange={onChange}
          value={320}
        >
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    act(() => {
      mockPanHandlers.onBegin?.();
      mockPanHandlers.onUpdate?.({ translationY: -50 });
    });

    expect(onChange).not.toHaveBeenCalled();

    act(() => {
      mockPanHandlers.onEnd?.();
    });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(370);
  });

  it('closes via mask click when closeOnMaskClick is true', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel closeOnMaskClick defaultOpen>
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    act(() => {
      testRenderer!.root
        .findByProps({
          testID: 'popup-mask',
        })
        .props.onPress();
    });

    expect(testRenderer!.toJSON()).toBeNull();
  });

  it('renders a header close button by default and closes on press', () => {
    const onCancel = jest.fn();
    const onOpenChange = jest.fn();
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel
          defaultOpen
          onCancel={onCancel}
          onOpenChange={onOpenChange}
          titleText="Panel title"
        >
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    act(() => {
      testRenderer!.root
        .findByProps({
          testID: 'floating-panel-close-button',
        })
        .props.onPress();
    });

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(testRenderer!.toJSON()).toBeNull();
  });

  it('hides the header close button when showCloseButton is false', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel
          defaultOpen
          showCloseButton={false}
          titleText="Panel title"
        >
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    expect(
      testRenderer!.root.findAllByProps({
        testID: 'floating-panel-close-button',
      }),
    ).toHaveLength(0);
  });

  it('renders header left and right slots around the title', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel
          defaultOpen
          renderHeaderLeft={() => <RNText>left-slot</RNText>}
          renderHeaderRight={() => <RNText>right-slot</RNText>}
          titleText="Panel title"
        >
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    const tree = JSON.stringify(testRenderer!.toJSON());
    expect(tree).toContain('left-slot');
    expect(tree).toContain('Panel title');
    expect(tree).toContain('right-slot');
    expect(tree.indexOf('left-slot')).toBeLessThan(tree.indexOf('Panel title'));
    expect(tree.indexOf('Panel title')).toBeLessThan(
      tree.indexOf('right-slot'),
    );
  });

  it('ignores header left and right slots when renderHeader is provided', () => {
    let testRenderer: renderer.ReactTestRenderer;

    act(() => {
      testRenderer = renderer.create(
        <Popup.FloatingPanel
          defaultOpen
          renderHeader={() => <RNText>custom-header</RNText>}
          renderHeaderLeft={() => <RNText>left-slot</RNText>}
          renderHeaderRight={() => <RNText>right-slot</RNText>}
          titleText="Panel title"
        >
          <RNText>content</RNText>
        </Popup.FloatingPanel>,
      );
    });

    const tree = JSON.stringify(testRenderer!.toJSON());
    expect(tree).toContain('custom-header');
    expect(tree).not.toContain('left-slot');
    expect(tree).not.toContain('right-slot');
    expect(tree).not.toContain('Panel title');
  });
});
