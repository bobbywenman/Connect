import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import type { NetworkPerson } from '@/features/people/listing';
import { buildRelationship } from '@/features/relationships';

import { computeLayout } from '../layout';
import { buildGraph } from '../model';
import { GraphCanvas } from './GraphCanvas';

function p(id: string, first: string, extra: Partial<NetworkPerson> = {}): NetworkPerson {
  return {
    id,
    first_name: first,
    last_name: 'Wenman',
    preferred_name: null,
    photo_path: null,
    tags: [],
    job_title: null,
    is_self: false,
    ...extra,
  };
}

const graph = buildGraph(
  [p('me', 'Alex', { is_self: true }), p('mom', 'Mom'), p('sarah', 'Sarah'), p('jake', 'Jake')],
  [buildRelationship('mom', 'sarah', 'parent'), buildRelationship('me', 'sarah', 'sibling')],
  'me',
);
const positions = computeLayout(graph);
const momSarahKey = graph.edges.find((e) => e.a === 'mom' || e.b === 'mom')!.key;

async function renderCanvas(props: Partial<Parameters<typeof GraphCanvas>[0]> = {}) {
  const handlers = { onTapNode: jest.fn(), onTapEmpty: jest.fn(), onOpenProfile: jest.fn() };
  const result = await render(
    <GestureHandlerRootView>
      <GraphCanvas
        graph={graph}
        positions={positions}
        centeredId={null}
        visibleIds={null}
        photoUrls={{}}
        {...handlers}
        {...props}
      />
    </GestureHandlerRootView>,
  );
  return { ...handlers, result };
}

// d3-force schedules one timer tick on creation; let it drain before teardown.
afterAll(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

describe('GraphCanvas', () => {
  it('renders a node per visible person with accessible labels and a hint', async () => {
    await renderCanvas();
    const sarah = screen.getByLabelText('Sarah Wenman');
    expect(sarah.props.accessibilityHint).toBe('Centers the graph on this person');
    expect(screen.getByLabelText('You')).toBeTruthy();
    expect(screen.getByLabelText('Jake Wenman')).toBeTruthy();
  });

  it('hides people outside the visible window', async () => {
    await renderCanvas({ visibleIds: new Set(['me', 'sarah']) });
    expect(screen.queryByLabelText('Jake Wenman')).toBeNull();
    expect(screen.getByLabelText('Sarah Wenman')).toBeTruthy();
  });

  it('shows no line labels when nobody is centered', async () => {
    await renderCanvas();
    expect(
      screen.queryByTestId(`graph-edge-label-${momSarahKey}`, { includeHiddenElements: true }),
    ).toBeNull();
  });

  it("labels the centered person's lines from their side", async () => {
    await renderCanvas({ centeredId: 'sarah' });
    // Sarah centered: Sarah's parent is Mom.
    expect(
      screen.getByTestId(`graph-edge-label-${momSarahKey}`, { includeHiddenElements: true }),
    ).toHaveTextContent('Parent');
    expect(screen.getByLabelText("Mom Wenman, Sarah's parent")).toBeTruthy();
  });

  it('marks the centered person with a ring and fades unconnected people', async () => {
    await renderCanvas({ centeredId: 'sarah' });
    expect(
      screen.getByTestId('graph-node-ring-sarah', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.getByTestId('graph-node-jake')).toHaveStyle({ opacity: 0.3 });
    expect(screen.getByTestId('graph-node-mom')).toHaveStyle({ opacity: 1 });
  });

  it('centers on activate and opens the profile from the screen reader action', async () => {
    const { onTapNode, onOpenProfile } = await renderCanvas();
    const sarah = screen.getByLabelText('Sarah Wenman');
    expect(sarah.props.accessibilityActions).toEqual([
      { name: 'activate' },
      { name: 'openProfile', label: 'Open profile' },
    ]);
    await fireEvent(sarah, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    expect(onTapNode).toHaveBeenCalledWith('sarah');
    await fireEvent(sarah, 'accessibilityAction', { nativeEvent: { actionName: 'openProfile' } });
    expect(onOpenProfile).toHaveBeenCalledWith('sarah');
  });

  it('draws the line layer when people are related', async () => {
    await renderCanvas();
    expect(screen.getByTestId('graph-edges', { includeHiddenElements: true })).toBeTruthy();
  });

  it('draws no line layer when nobody is related', async () => {
    const loners = buildGraph([p('me', 'Alex', { is_self: true }), p('jake', 'Jake')], [], 'me');
    await render(
      <GestureHandlerRootView>
        <GraphCanvas
          graph={loners}
          positions={computeLayout(loners)}
          centeredId={null}
          visibleIds={null}
          photoUrls={{}}
          onTapNode={jest.fn()}
          onTapEmpty={jest.fn()}
          onOpenProfile={jest.fn()}
        />
      </GestureHandlerRootView>,
    );
    expect(screen.queryByTestId('graph-edges', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByLabelText('Jake Wenman')).toBeTruthy();
  });

  it('keeps the zoom when the visible area changes size', async () => {
    await renderCanvas();
    const viewport = screen.getByTestId('graph-viewport');
    const scaleNow = () => {
      const style = [
        screen.getByTestId('graph-content', { includeHiddenElements: true }).props.style,
      ]
        .flat(Infinity)
        .find((x: { transform?: unknown }) => x && x.transform) as {
        transform: { scale?: number }[];
      };
      return style.transform.find((x) => x.scale !== undefined)?.scale;
    };
    // The mocked animated style is computed during render, so lay out twice per size: once
    // to run the fit, once to re-render with its result.
    const layout = async (height: number) => {
      for (let i = 0; i < 2; i++) {
        await act(async () => {
          fireEvent(viewport, 'layout', { nativeEvent: { layout: { width: 400, height } } });
        });
      }
    };
    await layout(300);
    const fitted = scaleNow();
    expect(fitted).not.toBe(1);
    await layout(220);
    expect(scaleNow()).toBe(fitted);
  });
});
