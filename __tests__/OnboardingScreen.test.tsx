import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {OnboardingScreen} from '../src/features/onboarding/screens/OnboardingScreen';

describe('OnboardingScreen Component', () => {
  const mockNavigation: any = {replace: jest.fn(), navigate: jest.fn(), goBack: jest.fn()};

  it('shows a branded welcome before profile setup', async () => {
    let tree: any;
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(<OnboardingScreen navigation={mockNavigation} route={{} as any} />);
    });

    expect(JSON.stringify(tree.toJSON())).toContain('Make room for your focus.');
    const start = tree.root.findByProps({testID: 'btn-start-onboarding'});
    await ReactTestRenderer.act(async () => start.props.onPress());

    const content = JSON.stringify(tree.toJSON());
    expect(content).toContain('Student Archetype');
    expect(content).toContain('Baseline Identity');
    expect(content).toContain('Day Scholar');
    expect(content).toContain('Hostel Resident');
    expect(content).toContain('Next Step');
  });
});
